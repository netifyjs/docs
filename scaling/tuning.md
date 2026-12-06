---
title: Making a server fast
description: 'A slow Netify server made fast one step at a time, with the measured gain from each change.'
---

# Making a server fast

A server written the obvious way can get a lot faster with a few small changes. In every benchmark here, most of the time goes on system calls, the requests your server makes to the operating system to send and receive bytes, and how your code writes and flushes decides how many of those it makes.

Every number was measured on the machine described on the [Performance](/scaling/performance#the-machine) page, using the commands at the bottom.

## Where it starts

The server is framed TCP: it reads a message and sends one back. Each core serves 128 connections, with 32 messages of 64 bytes in flight on each.

| Step                                    | Messages a second | Against the start |
| --------------------------------------- | ----------------- | ----------------- |
| Wait for each reply to reach the socket | 160,000           | 1x                |
| Stop waiting                            | 2,500,000         | 16x               |
| Flush once per read                     | 3,000,000         | 19x               |
| Run on four cores                       | 8,500,000         | 53x               |
| Forward without copying, on four cores  | 11,000,000        | 69x               |

The last row only applies to servers that pass messages on unchanged. For most servers, the fourth row is the one to aim for.

## Step 1: stop waiting on every reply

The first version holds each message back until the reply to the one before it has reached the socket.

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

Because the next message on that connection waits for the socket to take this reply, the server makes a system call for every message. Nothing here actually needs to wait, so drop the promise and the pause.

```ts
class EchoHandler extends InboundHandlerAdapter {
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.writeAndFlush(message)
  }
}
```

With nothing waiting, Netify can group the flushes. Everything a handler flushes while it's handling one read goes to the socket in a single write when that read ends. Across runs this measured between 2.1 and 2.9 million messages a second, up from 160,000. If a write fails, the error still reaches `exceptionCaught`.

## Step 2: flush once per read

The server above still asks for a flush on every message, and each request costs a little bookkeeping. You can skip it by queueing each reply with `write` and flushing in `channelReadComplete`, which runs once after everything from a read has been handled.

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

That ran at about 3 million messages a second on the same core. The gap to step 1 is small, and on four cores it disappears.

## Step 3: use every core

A Bun process runs on one core. [`Cluster`](/scaling/clustering) starts a copy of your server for each core, and they all listen on the same port.

```ts
import { Cluster } from '@netifyjs/netify'

new Cluster({ script: `${import.meta.dir}/server.ts`, workers: 4 }).start()
```

Four cores with four times the connections ran at about 8.6 million messages a second, close to three times what one core managed. The copies don't share memory, though, so players on different cores can't see each other unless you [split the world](/scaling/games#sharding-zones-across-cores) between them.

## Step 4: don't copy what you only pass on

This step only matters if your server forwards messages without changing them, like a proxy. Such a server can hand the bytes it read straight to the socket. On four cores that reached about 11.1 million messages a second, the same as a hand-written `Bun.listen` server doing the same job in the framework comparison. You'll find the handler under [Forwarding frames unchanged](/scaling/performance#forwarding-frames-unchanged).

## Sending to many clients

Broadcasts are limited by system calls too, and each client's socket needs at least one. These servers send 8 updates of 64 bytes to each of 1000 clients, tick after tick.

| How the tick is sent                           | Deliveries a second |
| ---------------------------------------------- | ------------------- |
| TCP, a flush after every update                | 440,000             |
| TCP, one flush per client per tick             | 450,000             |
| WebSocket, a write per client for every update | 700,000             |
| WebSocket, published to a topic                | 700,000             |
| UDP, a flush per packet or one per tick        | 225,000             |

The way you flush barely changes these numbers, because Netify groups the writes on all three transports. Everything you write to a client in one turn of the event loop goes out together when the turn ends, even if you flush after each update. On TCP and WebSocket that's one write per client, and on UDP the turn's packets go to the kernel in one batch. Before that grouping was added, a flush after every update ran at about 157,000 deliveries a second on TCP and WebSocket.

When everyone on a WebSocket server gets the same bytes, subscribe them to a topic and publish to it. It's about as fast, and your code doesn't need a loop over the clients.

```ts
for (const update of updates) server.publish('room', update)
```

Once a core spends all its time in those system calls, add cores. A [`Gateway`](/scaling/games#gateways) spreads the writes over other processes while the world stays in one.

## What won't help much

- **Swapping JSON for a binary format.** For small messages the CPU cost is about the same. Binary saves bandwidth.
- **Trimming your handlers.** A message passes through a pipeline in tens of nanoseconds, while a system call costs thousands.
- **A faster codec.** Measured in isolation, the decoders handle tens of millions of frames a second, far more than a socket delivers.

To find out where your own server spends its time, add a [`MetricsHandler`](/scaling/metrics).

## Run it yourself

The benchmarks live in [netifyjs/benchmarks](https://github.com/netifyjs/benchmarks), and these commands reproduce every number above.

```sh
bun run cluster naive 1 2
bun run cluster eager 1 2
bun run cluster framed 1 2
bun run cluster framed 4 8
bun run cluster joined 4 8
bun run fanout
```

The arguments to `cluster` are the server variant, the number of server processes and the number of load processes. Each load process opens 64 connections.

## Next

- [Performance](/scaling/performance) for how Netify compares with other servers
- [Metrics](/scaling/metrics)
