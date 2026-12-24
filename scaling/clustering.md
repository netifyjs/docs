---
title: Clustering
description: 'Run a Netify server on every CPU core with Cluster. The processes share one port and come back when they crash.'
---

# Clustering

A Bun process runs your JavaScript on one core. `Cluster` starts your server script several times, one process per core by default, all listening on the same port.

::: code-group

```ts twoslash [cluster.ts]
import { Cluster } from '@netifyjs/netify'

const cluster = new Cluster({
  script: `${import.meta.dir}/server.ts`,
  workers: 4,
}).start()

process.on('SIGTERM', (): void => {
  void cluster.stop()
})
```

```ts twoslash [server.ts]
import {
  Cluster,
  InboundHandlerAdapter,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Echoes everything back
 * @class
 */
class EchoHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Queues the reply
   * @param context the connection
   * @param message what came in
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.write(message)
  }

  /**
   * One flush per read batch
   * @param context the connection
   */
  public override channelReadComplete(context: HandlerContext): void {
    context.flush()
  }
}

await new ServerBootstrap()
  .options({ reusePort: true })
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<EchoHandler>('echo', new EchoHandler())
  })
  .bind({ port: 7000 })

console.log(
  `worker ${String(Cluster.workerId)} of ${String(Cluster.workerCount)}`,
)
```

:::

Start it with `bun cluster.ts`. The parent only starts and stops workers. Each worker runs `server.ts` and binds with `reusePort: true`. Without it, only the first worker gets the port. `WebSocketBootstrap` takes the same option.

`Cluster.workerId` gives a worker's index and `Cluster.workerCount` the total. Both are null outside a cluster, so the same file runs on its own. The other settings are under [`ClusterOptions`](/reference/options#clusteroptions).

## Restarts

When a worker dies, whatever the exit code, the cluster starts a new one with the same index. After `stop`, nothing comes back.

The first crash restarts straight away. A worker that keeps dying early, say because its port is taken, waits from 250 ms, doubling up to 10 s. The wait resets once a worker has stayed up a second after `Cluster.ready()`, or ten seconds if it never calls it. A worker that calls `ready` and crashes straight away still waits. [`WorkerGroup`](/scaling/workers) shares this logic through `RestartPolicy`.

While you develop, set `restart: false` to see the first error once.

## Stopping without dropping players

`stop` sends each worker `SIGTERM` and kills any still running after `stopTimeout` (10 seconds by default). A worker hears about it through `Cluster.onStop`, where you call `shutdownGracefully`. That stops new connections and fires a `ShutdownEvent` on every channel, so your handlers can warn players. Anything still open at the deadline is closed.

Ctrl+C sends `SIGINT` to the workers too. Workers with `Cluster.onStop` ignore it and leave the stopping to the parent. A worker whose parent dies runs its `onStop` callback as well.

```ts twoslash
import {
  Cluster,
  InboundHandlerAdapter,
  ServerBootstrap,
  ShutdownEvent,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Warns players before the server goes
 * @class
 */
class Goodbye extends InboundHandlerAdapter<unknown> {
  /**
   * Sends the warning and leaves
   * @param context the connection
   * @param event what happened
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (!(event instanceof ShutdownEvent)) return

    context.writeAndFlush('server restarting\n')
    void context.close()
  }
}

const server = await new ServerBootstrap()
  .options({ reusePort: true })
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<Goodbye>('goodbye', new Goodbye())
  })
  .bind({ port: 7000 })

Cluster.ready()
Cluster.onStop((): Promise<void> => server.shutdownGracefully(8000))
```

`close` sends what's queued first, so the warning arrives. Keep the graceful timeout below `stopTimeout`, or the parent kills the worker early. If the callback throws or rejects, the worker logs `Stop callback failed` and exits with code 1. `WebSocketServer` has the same `shutdownGracefully`. The full steps are in [Shut down cleanly](/recipes/shutdown).

## Deploying new code

`reload` replaces the workers one at a time. By default it starts the new worker, waits for `Cluster.ready()`, then stops the old one. The port always has a listener.

```ts
process.on('SIGHUP', (): void => {
  cluster.reload().catch((error: unknown): void => {
    console.error(error)
  })
})
```

When each worker has its own port, as with [sharding](/scaling/sharding) or UDP, pass `'stop-first'`. Players on the worker being replaced reconnect.

If a new worker crashes or doesn't call `ready` within `readyTimeout` (10 seconds by default), `reload` rejects with `Worker is not ready`. In the default order the old worker is still running and the other slots are untouched. With `'stop-first'` the old worker is gone, and the usual restarts keep trying that slot.

`reload` during another reload rejects with `Cluster is reloading`. `stop` during a reload makes it reject with `Cluster is not running`.

`cluster.whenReady()` waits until every worker has called `ready`. To run this on a real host, see [Deploying](/production/deploying).

## Checking on workers

`cluster.stats` counts live workers and restarts. `cluster.workers` has a line for each one:

```ts twoslash
import { Cluster } from '@netifyjs/netify'

const cluster = new Cluster({ script: './server.ts', workers: 4 }).start()
// ---cut---
for (const { index, pid, isReady, age } of cluster.workers) {
  console.log(index, pid ?? 'down', isReady, `${(age / 1000).toFixed(0)}s`)
}
```

| Field     | What it is                                      |
| --------- | ----------------------------------------------- |
| `index`   | The worker's `Cluster.workerId`                 |
| `pid`     | Its process id, or null while it's down         |
| `isReady` | Whether it has called `Cluster.ready()`         |
| `age`     | Milliseconds since it started, 0 when it's down |

The [inspector](/production/inspector) shows the same on a page, with every connection in every worker.

## Load a module into every worker

Tracing and error reporting usually have to load before your code. Set `NETIFY_PRELOAD` to the module's path and every worker loads it before its script. Give the main process the same module with its own flag:

::: code-group

```sh [Bun]
NETIFY_PRELOAD=./tracing.ts bun --preload ./tracing.ts cluster.ts
```

```sh [Node.js]
NETIFY_PRELOAD=./tracing.js node --import ./tracing.js cluster.js
```

:::

Threads from [`WorkerPool` and `WorkerGroup`](/scaling/workers) load it too.

## Workers share nothing

The kernel picks which worker accepts each connection, and it stays there until it closes. A `ChannelGroup`, channel attribute or room in one worker knows nothing about the others.

To keep players who play together on one worker, give each worker its own port and have the lobby send players there. For messages between workers, use [`ShardLink`](/scaling/sharding).

## UDP on several cores

To keep one UDP port, run one process and set [`threads`](/scaling/workers#connection-threads). In a cluster each worker binds its own port. Clients pick one from a list or the lobby tells them.

```ts twoslash
import {
  Cluster,
  DatagramBootstrap,
  type DatagramChannel,
} from '@netifyjs/netify'

await new DatagramBootstrap()
  .handler((channel: DatagramChannel): void => {})
  .bind({ port: 9000 + (Cluster.workerId ?? 0) })

Cluster.ready()
```

Reliable UDP works the same way. Restart these workers with `reload('stop-first')`.

## When to use it

Use `Cluster` once one core can't keep up and workers don't need shared memory. On the test machine, 4 processes handled about 3.4 times the length-framed traffic of one (see [Performance](/scaling/performance#across-cores)). For shared state, [`WorkerGroup`](/scaling/workers#workergroup) runs the same layout as threads and performed about the same.

## Next

- [Sharding](/scaling/sharding) to send messages between workers
- [Inspector](/production/inspector) to watch the workers and their connections
- [Deploying](/production/deploying)
