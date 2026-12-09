---
title: Shut down cleanly
description: 'Stop a Netify server without dropping players. Warn clients, give them time to finish, handle SIGTERM and SIGINT, and stop a cluster.'
---

# Shut down cleanly

This server stops taking players, warns the ones it has and closes their connections on `SIGTERM` or Ctrl+C.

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

1. It stops accepting connections.
2. It fires a `ShutdownEvent` down every open channel's pipeline.
3. It waits until every channel has closed or `timeout` milliseconds have passed, then closes whatever's still open.

The promise settles once every connection is gone. The timeout is 10 seconds by default.

`GoodbyeHandler` closes straight away. A game might save progress first or let a match finish. `event.remaining` is the milliseconds left before the server closes the connection anyway, and `event.deadline` is that moment as a `Date.now()` timestamp.

```ts
const seconds = Math.ceil(event.remaining / 1000)
context.writeAndFlush(`Server restarts in ${String(seconds)} seconds\n`)
```

Handlers that don't recognise the event pass it on with `fireUserEventTriggered`. If one swallows it, the handlers after it never hear about the shutdown.

## Signals

`SIGTERM` is what Docker, Kubernetes, systemd and most process managers send. `SIGINT` is Ctrl+C. Both run `stop` here.

The listeners use `process.once`, so a second Ctrl+C kills the process at once.

`process.exit(0)` runs after the shutdown settles. Without it, something like a database pool or an interval can keep the process up.

## Watching signals with `Shutdown`

`Shutdown.watch` hooks `SIGINT` and `SIGTERM` for you and drains or closes a list of targets in order within one timeout budget. Targets with a `drain` method share the remaining time, and targets with only `close` are closed in turn.

```ts twoslash
import {
  ConsoleLogger,
  ServerBootstrap,
  Shutdown,
  type Channel,
} from '@netifyjs/netify'

const logger = new ConsoleLogger()
const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    void channel
  })
  .bind({ port: 7000 })

const shutdown = Shutdown.watch([server], {
  timeout: 5_000,
  exit: true,
  onError: (error: unknown): void => {
    logger.warn({ error }, 'Target failed during shutdown')
  },
})

console.log(shutdown.isRunning)
```

Signal listeners detach once shutdown finishes, or earlier if you call `shutdown.stop()`. Call `shutdown.run()` to trigger the same sequence from code. With `exit: true`, the process exits with `0` if every target succeeded or `1` if any threw.

## Readiness probes while draining

`server.isDraining` is `true` while `drain` or `shutdownGracefully` is running. Return `503` on your readiness endpoint so load balancers stop sending traffic before connections close.

```ts twoslash
import { ServerBootstrap, type Channel } from '@netifyjs/netify'

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    void channel
  })
  .bind({ port: 7000 })

Bun.serve({
  port: 8081,
  fetch: (request: Request): Response => {
    const { pathname } = new URL(request.url)
    if (pathname === '/ready') {
      if (!server.isOpen || server.isDraining) {
        return new Response('Draining', { status: 503 })
      }

      return new Response('Ready', { status: 200 })
    }

    return new Response('Not found', { status: 404 })
  },
})
```

## How long it can take

A close sends what's queued for that client first. `closeTimeout` cuts the socket of a client that has stopped reading, after 5 seconds by default. The sample sets 2 in `childOptions`.

The worst case is the graceful timeout plus `closeTimeout`, 7 seconds in the sample. Keep that under your platform's limit. `docker stop` waits 10 seconds by default, and Kubernetes waits 30.

::: tip
`WebSocketServer` has the same `shutdownGracefully`. Each WebSocket closes with code 1000 once its queue has gone out.
:::

## In a cluster

In a [cluster](/scaling/clustering), the parent owns the signals. `cluster.stop()` sends `SIGTERM` to every worker, and a worker hears it through `Cluster.onStop`.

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

`onStop` runs your callback, waits for its promise and exits the worker. `stop` turns off restarts first. A worker still running after `stopTimeout` gets killed, so keep the graceful timeout plus `closeTimeout` under it.

A worker with `onStop` ignores the `SIGINT` from Ctrl+C and waits for the parent's `SIGTERM`. If the parent dies without sending one, the worker runs `onStop` once it loses the parent.

`cluster.reload()` swaps workers one at a time and runs `onStop` on each old one. See [Deploying new code](/scaling/clustering#deploying-new-code).

## Next

- Restarts and reloads are in [Clustering](/scaling/clustering).
- [Clients](/guide/clients#reconnecting) shows a client that reconnects after the server goes.
- [Spot dead connections](/recipes/heartbeats) deals with connections that end without a goodbye.
