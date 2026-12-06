---
title: Worker threads
description: 'Move CPU heavy work off the event loop with WorkerPool and OffloadHandler, or run one server on several threads with WorkerGroup.'
---

# Worker threads

All the handlers on a server run on one thread. While one of them is busy with heavy CPU work, nothing else on that thread can read sockets, flush writes or fire timers, and every player feels the lag. Netify gives you two ways to move work onto other threads:

|                                    | What it does                                                                                               | Good for                                                                         |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `WorkerPool` with `OffloadHandler` | Keeps one server and sends the heavy jobs to other threads                                                 | A few message types that do expensive work, like pathfinding or image processing |
| `WorkerGroup`                      | Runs a whole copy of the server on each thread, like [Clustering](/scaling/clustering) does with processes | Lots of connections, when the copies need to share memory                        |

If the load comes from lots of connections and the copies don't need to share memory, `Cluster` is usually the better choice, for reasons given under [Threads or processes](#threads-or-processes).

## WorkerPool

A pool starts a fixed number of threads, and each one runs a script that answers jobs. In that script, you wrap a task function in a `WorkerService`. On the main thread, `run` sends a job to the least busy thread and resolves with its answer.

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

Jobs and results are copied between threads with structured clone. If you're done with a buffer, you can hand it over without a copy by passing it in the second argument, as in `pool.run(input, [input.buffer])`.

### When jobs fail

`run` rejects in a few ways:

| Error                                     | Cause                                                                         |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| The task's own message                    | The task threw                                                                |
| `Input is invalid` or `Output is invalid` | The input or result can't be cloned                                           |
| `Worker failed`                           | The thread died. The pool starts a new one.                                   |
| `Job timed out`                           | The job ran past `jobTimeout` milliseconds, and the thread was replaced       |
| `Pool is full`                            | The pool already holds `maxQueued` jobs (1024 by default), running or waiting |

If threads keep dying, the pool waits longer between restarts. Each thread is handed two jobs at a time, and any others wait in the pool. To avoid `Pool is full`, check `pool.isFull` before you call `run`, or `await pool.room()`, which resolves once there's space again. The other settings are under [`WorkerPoolOptions`](/reference/options#workerpooloptions), and `pool.stats` counts jobs running, queued, completed and failed, along with threads replaced.

## OffloadHandler

In a server you'll rarely call `run` yourself. `OffloadHandler` sits in the pipeline and sends each message that passes its `accepts` check to the pool. The result then carries on down the pipeline in place of the message.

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

Results come out in the same order their messages went in, even when a later job finishes first. Messages that fail the check pass straight through, but they still wait behind any jobs ahead of them, and a failed job goes to `exceptionCaught`. The `offload` server in [netifyjs/benchmarks](https://github.com/netifyjs/benchmarks) is laid out like this.

Share one pool across the whole server, but give each channel its own `OffloadHandler`, because the handler keeps track of order for a single connection. A `ByteBuf` can't cross to another thread, and `BytesHandler` is there to copy each frame into a `Uint8Array` first.

Two limits keep the queue in check. `maxInFlight` counts jobs for one connection and pauses reads from it once the limit's reached. `maxQueued` counts jobs across the whole pool. With `maxQueued` at its default of 1024 and `maxInFlight` at 16, 64 busy connections are enough to fill the pool. When that happens the handler doesn't fail the next job. It stops reading from that connection and hands the job over once the pool has space. If you don't want connections waiting on each other, set `maxQueued` to at least your connection count times `maxInFlight`, as the example does.

Each job's input is copied to the thread. If nothing else uses a buffer after the handler, `transfer` moves it over without a copy, as in `transfer: (bytes: Uint8Array) => [bytes.buffer]`.

Offloading only pays off when each job is expensive. With 200 µs of work per message, 4 workers took the server from 5k to 19.3k messages a second, and 8 workers got it to 38.1k. For a job of a few microseconds, copying the data there and back costs more than the work itself, so profile before you offload.

## WorkerGroup

`WorkerGroup` runs one server script on several threads inside the same process. The script binds with `reusePort: true`, as it would in a cluster. What threads give you over processes is memory they can all read and write, through a `SharedArrayBuffer`.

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

Inside a thread, `WorkerGroup.shared()` resolves with the buffer once the parent sends it. Only call it when the group was given `shared`, because otherwise the promise never settles. Anything that more than one thread writes to needs `Atomics`, which make each read and write happen as one step. `Cluster.workerId` and `Cluster.workerCount` work in threads too.

When a thread dies, the group logs it and starts a new one with the same id and shared memory. If it keeps dying within ten seconds of starting, the group waits between tries, from 250 ms up to 10 s. Pass `restart: false` to turn restarts off, or a `logger` to send the reports somewhere other than the console. `group.stats` tells you how many threads are alive and how many restarts there have been.

The group gives its threads a link name and a secret, the same way a cluster does for its workers, and [`ShardLink.open()`](/scaling/sharding) works between threads with no extra setup.

`group.stop()` ends the threads straight away. If a thread needs to clean up first, register a callback with `WorkerGroup.onStop`, and it gets `stopTimeout` (10 seconds by default) before it's ended.

```ts
WorkerGroup.onStop((): Promise<void> => server.shutdownGracefully(8000))
```

Shared memory is raw bytes, which suits counters, rate limits and lookup tables. You can't put a `ChannelGroup` or any other object in it, so players on different threads still can't share a broadcast group. To keep players who can see each other together, split the world by zone as in [Game servers](/scaling/games#sharding-zones-across-cores).

## Threads or processes

On the framed TCP benchmark, 4 threads performed about the same as 4 processes. Where they differ is in what happens when something breaks. A crashed process only takes itself down, and `Cluster` starts it again. `WorkerGroup` restarts a thread that throws, but a thread that brings down the runtime takes every other thread with it.

`Cluster` is the safer default. `WorkerGroup` makes sense when you need the shared memory or want to deploy a single process. The benchmark commands are on [Performance](/scaling/performance#running-the-benchmarks).

## Next

- [Clustering](/scaling/clustering)
- [Metrics](/scaling/metrics) to find out where the time goes
