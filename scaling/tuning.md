---
title: Making a server fast
description: 'A slow Netify server made fast one step at a time, with the measured gain from each change.'
---

# Making a server fast

On every benchmark here, most of the time goes on the operating system sending and receiving. How your code writes and flushes decides how often that happens.

Below, a server written the obvious way gets faster one step at a time. Every number here was measured on the machine described on the [Performance](/scaling/performance#the-machine) page, with the commands at the bottom.

## Where it starts

A framed TCP server that reads a message and sends one back. Each core serves 128 connections with 32 messages in flight on each, 64 bytes a message.

| Step                                    | Messages a second | Against the start |
| --------------------------------------- | ----------------- | ----------------- |
| Wait for each reply to reach the socket | 160,000           | 1x                |
| Stop waiting                            | 2,500,000         | 16x               |
| Flush once per read                     | 3,000,000         | 19x               |
| Run on four cores                       | 8,500,000         | 53x               |
| Forward without copying, on four cores  | 11,000,000        | 69x               |

The last row only applies to servers that pass messages on unchanged. For everyone else the fourth row is the one to aim for.

## Step 1: stop waiting on every reply

This server holds each message back until the reply before it is on the socket.

```ts
class EchoHandler extends InboundHandlerAdapter {
  public override async channelRead(
    context: HandlerContext,
    message: unknown,
  ): Promise<void> {
    const channel = context.channel

    channel.pauseReads()
    try {
      context.writeAndFlush(message)
      await channel.flushed()
    } finally {
      channel.resumeReads()
    }
  }
}
```

The next message on that connection waits for the socket to take this one. That costs a system call per message. Nothing needs to wait here. Drop the promise and the pause.

```ts
class EchoHandler extends InboundHandlerAdapter {
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.writeAndFlush(message)
  }
}
```

Now Netify can group the flushes. Everything a handler flushes while one read is being handled goes to the socket in a single write at the end of it. Across runs that measured between 2.1 and 2.9 million messages a second, up from 160,000. A write that fails still reaches `exceptionCaught`.

## Step 2: flush once per read

The server above still asks for a flush on every message, and each one costs a little bookkeeping. To skip it, queue each reply with `write` and flush in `channelReadComplete`, which runs once after everything from a read has been handled.

```ts
class EchoHandler extends InboundHandlerAdapter {
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.write(message)
  }

  public override channelReadComplete(context: HandlerContext): void {
    context.flush()
  }
}
```

That ran at about 3 million messages a second on the same core. The gap to step 1 is small, and on four cores it closes. Treat this one as a tidy-up.

## Step 3: use every core

One process uses one core. [`Cluster`](/scaling/clustering) starts a copy of your server per core, and they all listen on the same port.

```ts
import { Cluster } from '@netifyjs/netify'

new Cluster({ script: `${import.meta.dir}/server.ts`, workers: 4 }).start()
```

Four cores with four times the connections ran at about 8.6 million messages a second, close to three times one core. Players on different cores can't see each other's memory. [Game servers](/scaling/games) covers how to split a world.

## Step 4: don't copy what you only pass on

Skip this if your server builds its own replies.

A proxy that forwards messages unchanged can hand the bytes it read straight to the socket. On four cores that reached about 11.1 million messages a second. In the framework comparison it ran level with a hand-written `Bun.listen` server doing the same job. [Forwarding frames unchanged](/scaling/performance#forwarding-frames-unchanged) has the handler.

## Sending to many clients

Broadcasts follow the same rule. What costs you is the number of system calls, and each client's socket needs at least one.

These servers send 8 updates of 64 bytes to each of 1000 clients, tick after tick.

| How the tick is sent                           | Deliveries a second |
| ---------------------------------------------- | ------------------- |
| TCP, a flush after every update                | 440,000             |
| TCP, one flush per client per tick             | 450,000             |
| WebSocket, a write per client for every update | 700,000             |
| WebSocket, published to a topic                | 700,000             |
| UDP, a flush per packet or one per tick        | 225,000             |

Netify groups these for you on all three. Everything you write to a client in one turn of the event loop goes out together at the end of it, even if you flush after each update. On TCP and WebSocket that's one write per client. On UDP the turn's packets go to the kernel in one batch.

Before that was added, a flush after every update ran at about 157,000 deliveries a second on TCP and WebSocket.

When everyone on a WebSocket server gets the same bytes, subscribe them to a topic and publish to it. It's about as fast, and you don't have to loop.

```ts
for (const update of updates) server.publish('room', update)
```

If a core spends all its time in those system calls, add cores. A [`Gateway`](/scaling/games#gateways) spreads the writes over the other processes while the world stays in one.

## What won't help much

- **Swapping JSON for a binary format.** For small messages the CPU cost is about the same. Binary wins on bandwidth.
- **Trimming your handlers.** A message passes through a pipeline in tens of nanoseconds. A system call costs thousands.
- **A faster codec.** The decoders handle tens of millions of frames a second in isolation, far more than a socket delivers.

`MetricsHandler` counts bytes and messages per connection, and the commands below reproduce every number on this page.

## Run it yourself

The benchmarks live in [netifyjs/benchmarks](https://github.com/netifyjs/benchmarks).

```sh
bun run cluster naive 1 2
bun run cluster eager 1 2
bun run cluster framed 1 2
bun run cluster framed 4 8
bun run cluster joined 4 8
bun run fanout
```

The arguments to `cluster` are the server variant, the number of server processes and the number of load processes. Each load process opens 64 connections.
