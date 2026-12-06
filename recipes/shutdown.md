---
title: Shut down cleanly
description: 'Stop a Netify server without dropping players. Warn clients, give them time to finish, handle SIGTERM and SIGINT, and stop a cluster.'
---

# Shut down cleanly

When you deploy, the old server gets a signal and a few seconds before it's killed. In that time it should stop taking new players and warn the ones it has, then close their connections properly so nobody loses the last thing they did. The server below does that on `SIGTERM` and Ctrl+C, and the last section covers a cluster.

## The server

```ts twoslash
import {
  ConsoleLogger,
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  ServerBootstrap,
  ShutdownEvent,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const logger = new ConsoleLogger()

/**
 * Warns the player and hangs up
 * @class
 */
export class GoodbyeHandler extends InboundHandlerAdapter<string> {
  /**
   * Says goodbye when the server stops
   * @param context where this handler sits
   * @param event whatever was fired
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (!(event instanceof ShutdownEvent)) {
      context.fireUserEventTriggered(event)
      return
    }

    context.writeAndFlush('Server is restarting\n')
    void context.close()
  }
}

const server = await new ServerBootstrap()
  .childOptions({ closeTimeout: 2_000 })
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineBasedFrameDecoder>(
        'framer',
        new LineBasedFrameDecoder({ maxLength: 1024 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<GoodbyeHandler>('goodbye', new GoodbyeHandler())
  })
  .bind({ port: 7000 })

/**
 * Shuts down gracefully, then exits
 * @param signal what the process got
 */
const stop = (signal: string): void => {
  logger.warn({ signal, connections: server.connections }, 'Shutting down')

  void server.shutdownGracefully(5_000).then((): void => {
    process.exit(0)
  })
}

process.once('SIGTERM', stop)
process.once('SIGINT', stop)
```

Connect with `nc localhost 7000`, then press Ctrl+C on the server. The client gets `Server is restarting`, the connection closes and the server exits.

## What shutdownGracefully does

`server.shutdownGracefully(timeout)` runs in three steps:

1. It stops accepting connections. Players already connected carry on as normal.
2. It fires a `ShutdownEvent` down every open channel's pipeline, the same way `IdleStateHandler` fires its idle events.
3. It waits until every channel has closed or `timeout` milliseconds have passed, whichever comes first, then closes whatever's still open.

The promise settles once every connection is gone. Without a timeout it waits 10 seconds.

`GoodbyeHandler` closes straight away, which suits a chat server. A game might save the player's progress first, let a match that's nearly over finish, or tell the client how long it has left. `event.remaining` is the number of milliseconds left before the server closes the connection anyway, and `event.deadline` is the same moment as a `Date.now()` timestamp.

```ts
const seconds = Math.ceil(event.remaining / 1000)
context.writeAndFlush(`Server restarts in ${String(seconds)} seconds\n`)
```

Handlers that don't recognise the event have to pass it on with `fireUserEventTriggered`, as `GoodbyeHandler` does. If one in front swallows it, the handlers after it never hear about the shutdown.

## Signals

`SIGTERM` is what Docker, Kubernetes, systemd and most process managers send first. `SIGINT` is Ctrl+C. Both run `stop` here.

The listeners use `process.once`, which removes them after the first signal. A second Ctrl+C gets Bun's default behaviour and kills the process at once. If a shutdown hangs while you're testing, press it again.

`process.exit(0)` runs after the shutdown settles. Without it the process can stay up for anything else still holding it open, like a database pool or an interval.

## How long it can take

A close sends whatever's queued for that client before it ends the socket. A client that has stopped reading would hold that up forever. `closeTimeout` cuts the socket after a set time, 5 seconds by default (the sample sets 2 in `childOptions`).

The worst case is the graceful timeout plus `closeTimeout`, 7 seconds in the sample. Keep that under the time your platform waits before it kills the process. `docker stop` waits 10 seconds by default, and Kubernetes waits 30.

::: tip
`WebSocketServer` from `WebSocketBootstrap` has the same `shutdownGracefully`. Each WebSocket closes with code 1000 once its queue has gone out.
:::

## In a cluster

In a [cluster](/scaling/clustering), the parent process owns the signals and each worker shuts its own server down. The parent calls `cluster.stop()`, which sends `SIGTERM` to every worker. A worker hears it through `Cluster.onStop`.

::: code-group

```ts twoslash [cluster.ts]
import { Cluster } from '@netifyjs/netify'

const cluster = new Cluster({
  script: `${import.meta.dir}/server.ts`,
  stopTimeout: 10_000,
}).start()

/**
 * Stops every worker, then exits
 */
const stop = (): void => {
  void cluster.stop().then((): void => {
    process.exit(0)
  })
}

process.once('SIGTERM', stop)
process.once('SIGINT', stop)
```

```ts twoslash [server.ts]
import { InboundHandlerAdapter } from '@netifyjs/netify'

declare class GoodbyeHandler extends InboundHandlerAdapter<unknown> {}
// ---cut---
import { Cluster, ServerBootstrap, type Channel } from '@netifyjs/netify'

const server = await new ServerBootstrap()
  .options({ reusePort: true })
  .childOptions({ closeTimeout: 2_000 })
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<GoodbyeHandler>('goodbye', new GoodbyeHandler())
  })
  .bind({ port: 7000 })

Cluster.ready()
Cluster.onStop((): Promise<void> => server.shutdownGracefully(5_000))
```

:::

`onStop` runs your callback, waits for its promise and exits the worker. `stop` turns off restarts before anything else, so a worker that exits during shutdown stays down. A worker still running after `stopTimeout` gets killed. The same sum applies here: keep the graceful timeout plus `closeTimeout` under `stopTimeout`.

::: warning
Ctrl+C in a terminal sends `SIGINT` to the workers too, and `onStop` only listens for `SIGTERM`. Workers stopped that way exit at once without saying goodbye. To try the graceful path locally, send `SIGTERM` to the parent with `kill`.
:::

To deploy new code without stopping at all, `cluster.reload()` swaps the workers one at a time and uses the same `onStop` on each old worker, as described in [Deploying new code](/scaling/clustering#deploying-new-code).

## Next

- Restarts and reloads are in [Clustering](/scaling/clustering).
- [Clients](/guide/clients#reconnecting) shows a client that reconnects after the server goes.
- [Spot dead connections](/recipes/heartbeats) deals with connections that end without a goodbye.
