---
title: Worker threads
description: 'Move CPU heavy work off the event loop with WorkerPool and OffloadHandler, or run one server on several threads with WorkerGroup and the threads option.'
---

# Worker threads

Every handler on a server runs on one thread. Heavy CPU work there holds up sockets, writes and timers for every player.

|                                    | What it does                                                                                               | Good for                                                                         |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `WorkerPool` with `OffloadHandler` | Keeps one server and sends the heavy jobs to other threads                                                 | A few message types that do expensive work, like pathfinding or image processing |
| `WorkerGroup`                      | Runs a whole copy of the server on each thread, like [Clustering](/scaling/clustering) does with processes | Lots of connections, when the copies need to share memory                        |
| [`threads`](#connection-threads)   | Keeps one server and holds its connections on other threads                                                | Thousands of players on one server, where sending takes most of the time         |

If the copies don't need to share memory, `Cluster` is usually better. See [Threads or processes](#threads-or-processes).

## Connection threads

Sending to thousands of players can fill a core before your game logic does. Set `threads` to hold the connections on other threads. Your handlers stay on the thread that called `bind`, so your code doesn't change.

::: code-group

```ts twoslash [WebSocket]
import { WebSocketBootstrap, type WebSocketChannel } from '@netifyjs/netify'
declare const setup: (channel: WebSocketChannel) => void
// ---cut---
await new WebSocketBootstrap()
  .options({ threads: 4 })
  .childHandler(setup)
  .bind({ port: 7000 })
```

```ts twoslash [TCP]
import { ServerBootstrap, type Channel } from '@netifyjs/netify'
declare const setup: (channel: Channel) => void
// ---cut---
await new ServerBootstrap()
  .options({ threads: 4 })
  .childHandler(setup)
  .bind({ port: 7000 })
```

```ts twoslash [UDP]
import { DatagramBootstrap, type DatagramChannel } from '@netifyjs/netify'
declare const setup: (channel: DatagramChannel) => void
// ---cut---
await new DatagramBootstrap().handler(setup).bind({ port: 7000, threads: 4 })
```

```ts twoslash [Reliable UDP]
import { ReliableBootstrap, type DatagramChannel } from '@netifyjs/netify'
declare const setup: (channel: DatagramChannel) => void
// ---cut---
await new ReliableBootstrap().handler(setup).bind({ port: 7000, threads: 4 })
```

:::

The threads do the socket work, TLS and WebSocket framing. Limits, topics, broadcasts and certificate reloads work the same as without them, and so do servers bundled into one file.

| Threads | Good for                                                  |
| ------- | --------------------------------------------------------- |
| None    | A few hundred players, or a machine with one or two cores |
| 2       | Four cores                                                |
| 4       | Eight cores or more                                       |

An error on a thread is logged and its connections stay open. If a thread dies, Netify starts another. UDP players carry on with the threads that are left, but TCP and WebSocket players have to reconnect because their sockets died with it.

The [inspector](/production/inspector) shows how busy each thread is.

## WorkerPool

A pool starts a fixed number of threads, each running a script that wraps a task in a `WorkerService`. `run` sends a job to the least busy thread and resolves with its answer.

::: code-group

```ts twoslash [main.ts]
import { WorkerPool } from '@netifyjs/netify'

/**
 * A path to find
 */
type Route = {
  /**
   * Start tile
   */
  readonly from: number
  /**
   * End tile
   */
  readonly to: number
}

const pool = new WorkerPool<Route, number[]>({
  script: `${import.meta.dir}/pathfinder.ts`,
  workers: 4,
})

const path = await pool.run({ from: 12, to: 840 })

await pool.close()
```

```ts twoslash [pathfinder.ts]
import { WorkerService } from '@netifyjs/netify'

/**
 * A path to find
 */
type Route = {
  /**
   * Start tile
   */
  readonly from: number
  /**
   * End tile
   */
  readonly to: number
}

new WorkerService<Route, number[]>((route: Route): number[] => [
  route.from,
  route.to,
]).listen()
```

:::

Jobs and results are copied with structured clone. To hand over a buffer you're done with, pass it in the second argument, as in `pool.run(input, [input.buffer])`.

### When jobs fail

| Error                                     | Cause                                                                         |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| The task's own message                    | The task threw                                                                |
| `Input is invalid` or `Output is invalid` | The input or result can't be cloned                                           |
| `Worker failed`                           | The thread died. The pool starts a new one.                                   |
| `Job timed out`                           | The job ran past `jobTimeout` milliseconds, and the thread was replaced       |
| `Pool is full`                            | The pool already holds `maxQueued` jobs (1024 by default), running or waiting |

Threads that keep dying are restarted with growing waits. Each thread gets two jobs at a time and the rest wait in the pool. To avoid `Pool is full`, check `pool.isFull` before `run`, or `await pool.room()`. The other settings are under [`WorkerPoolOptions`](/reference/options#workerpooloptions). `pool.stats` counts jobs running, queued, completed and failed, and threads replaced.

## OffloadHandler

`OffloadHandler` sends each message that passes its `accepts` check to the pool. The result carries on down the pipeline in its place.

```ts twoslash
import {
  ByteBuf,
  InboundHandlerAdapter,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  OffloadHandler,
  ServerBootstrap,
  WorkerPool,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Copies frames out so they can cross to a thread
 * @class
 */
class BytesHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Hands on a plain copy of the frame
   * @param context where to pass it
   * @param message a frame
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof ByteBuf)) {
      context.fireChannelRead(message)
      return
    }

    context.fireChannelRead(message.readBytes(message.readableBytes))
  }
}

/**
 * Sends the results back
 * @class
 */
class ReplyHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Queues a result
   * @param context the connection
   * @param message what the thread sent back
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.write(message)
  }

  /**
   * One flush per batch
   * @param context the connection
   */
  public override channelReadComplete(context: HandlerContext): void {
    context.flush()
  }
}

const pool = new WorkerPool<Uint8Array, Uint8Array>({
  script: `${import.meta.dir}/work.ts`,
  workers: 4,
  maxQueued: 64 * 1024,
})

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 64 * 1024,
          lengthFieldLength: 4,
          initialBytesToStrip: 4,
        }),
      )
      .addLast<LengthFieldPrepender>(
        'prepender',
        new LengthFieldPrepender({ lengthFieldLength: 4 }),
      )
      .addLast<BytesHandler>('bytes', new BytesHandler())
      .addLast<OffloadHandler<Uint8Array, Uint8Array>>(
        'work',
        new OffloadHandler<Uint8Array, Uint8Array>({
          pool,
          accepts: (message: unknown): message is Uint8Array =>
            message instanceof Uint8Array,
          maxInFlight: 64,
        }),
      )
      .addLast<ReplyHandler>('reply', new ReplyHandler())
  })
  .bind({ port: 7000 })
```

Results come out in the order their messages went in. Messages that fail the check pass through, but still wait behind jobs ahead of them. A failed job goes to `exceptionCaught`. The `offload` server in [netifyjs/benchmarks](https://github.com/netifyjs/benchmarks) is laid out like this.

Share one pool, but give each channel its own `OffloadHandler`, since it tracks order per connection. A `ByteBuf` can't cross threads, so `BytesHandler` copies each frame into a `Uint8Array`.

| Limit         | Default | Counts                  | When it's reached                                                   |
| ------------- | ------- | ----------------------- | ------------------------------------------------------------------- |
| `maxInFlight` | 16      | Jobs for one connection | Reads from that connection pause                                    |
| `maxQueued`   | 1024    | Jobs across the pool    | The handler stops reading and hands the job over once there's space |

At those defaults, 64 busy connections fill the pool. To stop connections waiting on each other, set `maxQueued` to at least your connection count times `maxInFlight`, as the example does.

If nothing uses a buffer after the handler, `transfer` moves it without a copy, as in `transfer: (bytes: Uint8Array) => [bytes.buffer]`.

With 200 µs of work per message, 4 workers took the server from 5k to 19.3k messages a second, and 8 workers to 38.1k. For a job of a few microseconds the copying costs more than the work, so profile before you offload.

## WorkerGroup

`WorkerGroup` runs one server script on several threads in one process. The script binds with `reusePort: true`, as in a cluster. The threads can share memory through a `SharedArrayBuffer`.

::: code-group

```ts twoslash [main.ts]
import { WorkerGroup } from '@netifyjs/netify'

const shared = new SharedArrayBuffer(4)

const group = new WorkerGroup({
  script: `${import.meta.dir}/server.ts`,
  workers: 4,
  shared,
  env: { PORT: '7000' },
}).start()

setInterval((): void => {
  console.log(`${String(Atomics.load(new Int32Array(shared), 0))} connections`)
}, 1000)
```

```ts twoslash [server.ts]
import {
  ByteBuf,
  Cluster,
  InboundHandlerAdapter,
  ServerBootstrap,
  WorkerGroup,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const counter = new Int32Array(await WorkerGroup.shared())

/**
 * Counts connections across every thread
 * @class
 */
class CountHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Bumps the shared counter and says hello
   * @param context the connection
   */
  public override channelActive(context: HandlerContext): void {
    Atomics.add(counter, 0, 1)

    context.writeAndFlush(
      ByteBuf.fromString(`thread ${String(Cluster.workerId)}\n`),
    )
  }
}

await new ServerBootstrap()
  .options({ reusePort: true })
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<CountHandler>('count', new CountHandler())
  })
  .bind({ port: Number(Bun.env.PORT) })
```

:::

In a thread, `WorkerGroup.shared()` resolves with the buffer from the parent. Only call it when the group was given `shared`, or the promise never settles. Anything more than one thread writes needs `Atomics`. `Cluster.workerId` and `Cluster.workerCount` work in threads too.

A dead thread is logged and restarted with the same id and shared memory. If it keeps dying within ten seconds of starting, the group backs off from 250 ms up to 10 s. Pass `restart: false` to turn restarts off, or a `logger` to send the reports elsewhere. `group.stats` gives live threads and restarts.

The group gives its threads a link name and a secret, as a cluster does, so [`ShardLink.open()`](/scaling/sharding) works between threads with no setup.

`group.stop()` ends the threads straight away. A callback registered with `WorkerGroup.onStop` gets `stopTimeout` (10 seconds by default) to clean up first.

```ts
WorkerGroup.onStop((): Promise<void> => server.shutdownGracefully(8000))
```

Shared memory is raw bytes, good for counters, rate limits and lookup tables. A `ChannelGroup` can't go in it, so players on different threads can't share a broadcast group. Split the world by zone as in [Game servers](/scaling/games#sharding-zones-across-cores).

## Shared memory ring buffer

For high-throughput byte streams between two threads without `postMessage` serialisation, use `SharedRingBuffer`. It's a lock-free single-producer single-consumer byte-frame ring over a `SharedArrayBuffer`, with `write`, `read`, `readInto`, `wait` and `notify`.

Create the ring in the parent with `SharedRingBuffer.create({ capacity })`, pass `ring.buffer` as `shared` to `WorkerGroup`, and attach on the worker with `SharedRingBuffer.from(buffer)`.

::: code-group

```ts twoslash [main.ts]
import { SharedRingBuffer, WorkerGroup } from '@netifyjs/netify'

const ring = SharedRingBuffer.create({ capacity: 64 * 1024 })

const group = new WorkerGroup({
  script: `${import.meta.dir}/consumer.ts`,
  workers: 1,
  shared: ring.buffer,
}).start()

const payload = new TextEncoder().encode('hello')
if (ring.write(payload)) ring.notify()

await group.stop()
```

```ts twoslash [consumer.ts]
import { SharedRingBuffer, WorkerGroup } from '@netifyjs/netify'

const ring = SharedRingBuffer.from(await WorkerGroup.shared())
const scratch = new Uint8Array(1024)

for (;;) {
  const size = ring.readInto(scratch)
  if (size >= 0) {
    console.log(new TextDecoder().decode(scratch.subarray(0, size)))
    continue
  }

  ring.wait(100)
}
```

:::

`read()` returns a fresh `Uint8Array` or `null`. `readInto(target)` copies into a reusable buffer and returns the frame length, `-1` if empty or `-2` if `target` is too small. `capacity` rounds up to a power of two between `64` bytes and `1 GiB` (`65536` by default). See [`SharedRingOptions`](/reference/options#sharedringoptions) and [Shared ring buffer](/scaling/performance#shared-ring-buffer).

## Threads or processes

On the framed TCP benchmark, 4 threads did about the same as 4 processes. A crashed process only takes itself down and `Cluster` restarts it. `WorkerGroup` restarts a thread that throws, but a thread that crashes the runtime takes every thread with it.

`Cluster` is the safer default. `WorkerGroup` makes sense for shared memory or a single process deploy. The benchmark commands are on [Performance](/scaling/performance#running-the-benchmarks).

## Next

- [Clustering](/scaling/clustering)
- [Metrics](/scaling/metrics) to find out where the time goes
- [Inspector](/production/inspector) to see what each pool is busy with
