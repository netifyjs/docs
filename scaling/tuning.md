---
title: Making a server fast
description: 'A slow Netify server made fast one step at a time, with the measured gain from each change.'
---

# Making a server fast

On every benchmark here, most of the time goes on the operating system sending and receiving. How your code writes and flushes decides how often that happens.

Below, a server written the obvious way gets faster one step at a time. Every number here was measured on the machine described on the [Performance](/scaling/performance#the-machine) page, with the commands at the bottom.

## Where it starts

A framed TCP server that reads a message and sends one back. Each core serves 128 connections with 32 messages in flight on each, 64 bytes a message.

| Step                                   | Messages a second | Against the start |
| -------------------------------------- | ----------------- | ----------------- |
| Await a write and a flush per message  | 163,000           | 1x                |
| Stop awaiting                          | 192,000           | 1.2x              |
| Flush once per read                    | 2,900,000         | 18x               |
| Run on four cores                      | 8,600,000         | 53x               |
| Forward without copying, on four cores | 11,100,000        | 68x               |

The last row only applies to servers that pass messages on unchanged. For everyone else the fourth row is the one to aim for.

## Step 1: stop awaiting every write

This is how most servers start.

```ts
class EchoHandler extends InboundHandlerAdapter {
  public override async channelRead(
    context: HandlerContext,
    message: unknown,
  ): Promise<void> {
    await context.writeAndFlush(message)
  }
}
```

Each message makes a promise, and the next message on that connection waits for the socket to take this one. Nothing reads that promise, so drop it.

```ts
class EchoHandler extends InboundHandlerAdapter {
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.writeAndFlushSync(message)
  }
}
```

That's worth about 20%. A write that fails still reaches `exceptionCaught`.

## Step 2: flush once per read

A flush is a system call. The server above makes one for every message, even though a single read from the socket often carries dozens of them.

Queue each reply with `writeSync` and flush in `channelReadComplete`, which runs once after everything from a read has been handled.

```ts
class EchoHandler extends InboundHandlerAdapter {
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.writeSync(message)
  }

  public override channelReadComplete(context: HandlerContext): Promise<void> {
    return context.flush()
  }
}
```

That took the server from 192,000 to about 2.9 million messages a second on the same core. It's the biggest gain on this page.

If you can't change where a handler flushes, put a `FlushConsolidationHandler` in front of it. See [Handlers](/guide/handlers).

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
| TCP, a flush after every update                | 160,000             |
| TCP, one flush per client per tick             | 460,000             |
| WebSocket, a write per client for every update | 158,000             |
| WebSocket, published to a topic                | 630,000             |

On TCP, queue everything a client gets this tick and flush once.

```ts
for (const channel of group) {
  for (const update of updates) channel.writeSync(update)
  void channel.flush()
}
```

On the native WebSocket server, subscribe clients to a topic and publish to it. Bun groups what each client is sent in one turn of the event loop.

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
