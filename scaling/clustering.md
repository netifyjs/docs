---
title: Clustering
description: 'Run a Netify server on every CPU core with Cluster. The processes share one port and come back when they crash.'
---

# Clustering

A Bun process runs your JavaScript on a single CPU core, however many the machine has. Once one core can't keep up with your players, `Cluster` lets you use the others. It starts your server script several times, one process per core by default, and all of them listen on the same port.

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

Start it with `bun cluster.ts`. The parent process does nothing except start and stop the workers. Each worker runs `server.ts`, a normal Netify server with one change. It binds with `reusePort: true` so several processes can listen on the same port. Without it, the first worker gets the port and every other one fails to bind. `WebSocketBootstrap` takes the same option.

Inside a worker, `Cluster.workerId` gives its index and `Cluster.workerCount` gives the total. Both are null when you run `server.ts` without the cluster, and the same file works on your machine and in production. The index is handy for tagging log lines, or for picking one worker to run a scheduled job. The other settings are under [`ClusterOptions`](/reference/options#clusteroptions).

## Restarts

When a worker dies, whatever the exit code, the cluster starts a new one with the same index. Calling `stop` turns that off first, and nothing comes back after it.

The first crash brings the worker back straight away. If it keeps dying before it gets going, say because its port is taken, the cluster waits between tries, starting at 250 ms and doubling up to 10 s. The wait goes back to zero once a worker has stayed up for a second after calling `Cluster.ready()`, or for ten seconds if it never calls it. A worker that calls `ready` and then crashes straight away still has to wait. [`WorkerGroup`](/scaling/workers) restarts threads the same way, and the logic for both lives in `RestartPolicy`.

While you're developing, set `restart: false` and you'll see the first error once rather than over and over.

## Stopping without dropping players

`stop` sends each worker `SIGTERM`, then kills any that are still running after `stopTimeout` (10 seconds by default). A worker finds out through `Cluster.onStop`, and that's the place to call `shutdownGracefully`. It stops taking new connections and fires a `ShutdownEvent` on every channel, which gives your handlers a chance to warn players. Anything still open when the time runs out gets closed.

Pressing Ctrl+C in the terminal sends `SIGINT` to the workers too. Workers with `Cluster.onStop` ignore it and leave the stopping to the parent. A worker whose parent dies runs its `onStop` callback as well.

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

Because `close` sends whatever is queued before it ends the socket, the warning reaches the player first. Keep the graceful timeout below `stopTimeout`, or the parent will kill the worker before it's done. If the callback throws or rejects, the worker logs `Stop callback failed` and exits with code 1. `WebSocketServer` has the same `shutdownGracefully`. The full steps are in [Shut down cleanly](/recipes/shutdown).

## Deploying new code

`reload` swaps the workers for fresh ones running your new code, one at a time. By default it starts the new worker, waits for it to call `Cluster.ready()`, and only then stops the old one. The shared port never goes without a listener.

```ts
process.on('SIGHUP', (): void => {
  cluster.reload().catch((error: unknown): void => {
    console.error(error)
  })
})
```

When each worker has its own port, as with [sharding](/scaling/sharding) or UDP, the new worker can't bind until the old one has gone. Pass `'stop-first'` in that case. Players on the worker being replaced reconnect, and the other workers carry on as normal.

`reload` relies on your workers calling `Cluster.ready()`. If a new worker crashes, or doesn't call it within `readyTimeout` (10 seconds by default), `reload` stops and rejects with `Worker is not ready`. In the default order the old worker is still running and the other slots haven't been touched, so a bad build leaves you where you started. With `'stop-first'` the old worker has already gone, and the usual restarts keep trying that slot.

Calling `reload` while another reload is running rejects with `Cluster is reloading`, and calling `stop` in the middle of one makes it reject with `Cluster is not running`.

In a start script, `cluster.whenReady()` waits until every worker has called `ready`. `cluster.stats` tells you how many workers are alive and how many restarts there have been. To run all this on a real host, see [Deploying](/production/deploying).

## Workers share nothing

The kernel decides which worker accepts each connection, and the connection stays on that worker until it closes. Because workers are separate processes, a `ChannelGroup`, a channel attribute or a room in one of them knows nothing about the others.

Games usually want everyone who plays together on the same worker. To get that, give each worker its own port and have the lobby tell players where to connect. When workers need to send messages to each other, use [`ShardLink`](/scaling/sharding).

## UDP on several cores

Bun's UDP sockets can't share a port between processes, so each worker binds its own. Clients then either pick one from a list or get told which one to use by the lobby.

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

`Cluster` is a good fit once one core can't keep up and your workers don't need to share memory. On the test machine, 4 processes handled about 3.4 times as much length-framed traffic as one (the full numbers are under [Performance](/scaling/performance#across-cores)). If your workers do need shared state, [`WorkerGroup`](/scaling/workers#workergroup) runs the same layout as threads inside one process, and it performed about the same.

## Next

- [Sharding](/scaling/sharding) to send messages between workers
- [Deploying](/production/deploying)
