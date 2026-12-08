---
title: Making a server fast
description: 'A slow Netify server made fast one step at a time, with the measured gain from each change.'
---

# Making a server fast

In every benchmark here most of the time goes on system calls, and how you write and flush decides how many you make. The numbers come from the machine on the [Performance](/scaling/performance#the-machine) page, using the commands at the bottom.

## Where it starts

The server is framed TCP echo. Each core serves 128 connections, with 32 messages of 64 bytes in flight on each.

| Step                                    | Messages a second | Against the start |
| --------------------------------------- | ----------------- | ----------------- |
| Wait for each reply to reach the socket | 160,000           | 1x                |
| Stop waiting                            | 2,500,000         | 16x               |
| Flush once per read                     | 3,000,000         | 19x               |
| Run on four cores                       | 8,500,000         | 53x               |
| Forward without copying, on four cores  | 11,000,000        | 69x               |

The last row only applies to servers that pass messages on unchanged.

## Step 1: stop waiting on every reply

The first version holds each message back until the previous reply has reached the socket.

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

That's a system call for every message. Drop the promise and the pause.

```ts
class EchoHandler extends InboundHandlerAdapter {
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.writeAndFlush(message)
  }
}
```

Now everything flushed during one read goes to the socket in one write when the read ends. Runs measured 2.1 to 2.9 million messages a second, up from 160,000. Failed writes still reach `exceptionCaught`.

## Step 2: flush once per read

Each flush request costs a little bookkeeping. Queue replies with `write` and flush in `channelReadComplete`, which runs once after a read.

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

That ran at about 3 million messages a second on one core. On four cores the gap to step 1 disappears.

## Step 3: use every core

[`Cluster`](/scaling/clustering) starts a copy of your server per core, all on the same port.

```ts
import { Cluster } from '@netifyjs/netify'

new Cluster({ script: `${import.meta.dir}/server.ts`, workers: 4 }).start()
```

Four cores with four times the connections ran at about 8.6 million messages a second. The copies don't share memory, so players on different cores can't see each other unless you [split the world](/scaling/games#sharding-zones-across-cores).

## Step 4: don't copy what you only pass on

A server that forwards messages unchanged, like a proxy, can hand the bytes it read straight to the socket. On four cores that reached about 11.1 million messages a second, level with a hand-written `Bun.listen` server in the framework comparison. The handler is under [Forwarding frames unchanged](/scaling/performance#forwarding-frames-unchanged).

## Sending to many clients

These servers send 8 updates of 64 bytes to each of 1000 clients, tick after tick.

| How the tick is sent                           | Deliveries a second |
| ---------------------------------------------- | ------------------- |
| TCP, a flush after every update                | 1,680,000           |
| TCP, one flush per client per tick             | 1,670,000           |
| WebSocket, a write per client for every update | 1,590,000           |
| WebSocket, published to a topic                | 1,790,000           |
| UDP, a flush per packet or one per tick        | 225,000             |

Flushing style barely matters here. Everything you write to a client in one event loop turn goes out together when it ends. On TCP and WebSocket that's one write per client, and on UDP one batch to the kernel. Before that grouping, a flush after every update ran at about 157,000 deliveries a second on TCP and WebSocket.

When every WebSocket client gets the same bytes, publish to a topic. It's about as fast and needs no loop.

```ts
for (const update of updates) server.publish('room', update)
```

Once a core spends all its time in system calls, add cores. A [`Gateway`](/scaling/games#gateways) spreads the writes over other processes while the world stays in one.

## What won't help much

| Change                            | Why it barely helps                                                   |
| --------------------------------- | --------------------------------------------------------------------- |
| Swapping JSON for a binary format | CPU cost is about the same for small messages. Binary saves bandwidth |
| Trimming your handlers            | A pipeline pass takes tens of nanoseconds, a system call thousands    |
| A faster codec                    | The decoders handle tens of millions of frames a second on their own  |

To see where your own server spends its time, add a [`MetricsHandler`](/scaling/metrics).

## Run it yourself

These commands from [netifyjs/benchmarks](https://github.com/netifyjs/benchmarks) reproduce every number above.

```sh
bun run cluster naive 1 2
bun run cluster eager 1 2
bun run cluster framed 1 2
bun run cluster framed 4 8
bun run cluster joined 4 8
bun run fanout
```

The `cluster` arguments are the server variant, server processes and load processes. Each load process opens 64 connections.

## Next

- [Performance](/scaling/performance) for how Netify compares with other servers
- [Metrics](/scaling/metrics)
