---
title: Spot dead connections
description: 'Close TCP connections that go quiet with ReadTimeoutHandler or IdleStateHandler, send pings, keep clients alive and handle UDP.'
---

# Spot dead connections

A client that loses signal sends no goodbye, and TCP can take minutes to notice. Close quiet connections yourself after a few seconds.

## Close after silence

If your clients send something every few seconds anyway, this is all you need.

```ts twoslash
import {
  ConsoleLogger,
  InboundHandlerAdapter,
  ReadTimeoutError,
  ReadTimeoutHandler,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const logger = new ConsoleLogger()

/**
 * Logs why a connection ended
 * @class
 */
export class ErrorHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Logs timeouts quietly and the rest loudly
   * @param context where this handler sits
   * @param error what went wrong
   */
  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    const fields = { err: error, channel: context.channel.id }

    if (error instanceof ReadTimeoutError) {
      logger.debug(fields, 'Client went quiet')
    } else {
      logger.warn(fields, 'Channel failed')
    }

    void context.close()
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addFirst<ReadTimeoutHandler>('timeout', new ReadTimeoutHandler(30_000))
      .addLast<ErrorHandler>('errors', new ErrorHandler())
  })
  .bind({ port: 7000 })
```

`ReadTimeoutHandler` closes the connection after 30 silent seconds. It fires a `ReadTimeoutError` into `exceptionCaught` first. It goes in with `addFirst` to see every read, and each connection needs its own.

## Ping first, then close

`IdleStateHandler` lets you choose what happens. This one pings the first time the client goes quiet and closes the second time.

```ts twoslash
import {
  IdleStateEvent,
  IdleStateHandler,
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  ServerBootstrap,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Pings quiet clients and drops ones that stay quiet
 * @class
 */
export class HeartbeatHandler extends InboundHandlerAdapter<string> {
  /**
   * Pings once, closes on the next quiet spell
   * @param context where this handler sits
   * @param event whatever was fired
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (!(event instanceof IdleStateEvent) || event.state !== 'reader') {
      context.fireUserEventTriggered(event)
      return
    }

    if (event.first) context.writeAndFlush('ping\n')
    else void context.close()
  }

  /**
   * Answers pings and keeps pongs to itself
   * @param context where this handler sits
   * @param line one line of text
   */
  public override channelRead(context: HandlerContext, line: string): void {
    if (line === 'ping') {
      context.writeAndFlush('pong\n')
      return
    }

    if (line === 'pong') return
    context.fireChannelRead(line)
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addFirst<IdleStateHandler>(
        'idle',
        new IdleStateHandler({ readerIdle: 15_000 }),
      )
      .addLast<LineBasedFrameDecoder>(
        'framer',
        new LineBasedFrameDecoder({ maxLength: 1024 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<HeartbeatHandler>('heartbeat', new HeartbeatHandler())
  })
  .bind({ port: 7000 })
```

After 15 quiet seconds it fires an `IdleStateEvent` with `first` set to true and the server sends `ping`. A `pong` resets the clock. Another 15 quiet seconds fire it again with `first` false, and the connection closes.

Pass on user events you don't recognise. Otherwise later handlers never see things like a [`ShutdownEvent`](/recipes/shutdown).

It also takes `writerIdle`, for when you haven't sent anything, and `allIdle`, for when neither side has. Writes count once they're flushed.

## Keeping a client alive

A client that pings whenever it's quiet never looks dead to the server. Use the same `IdleStateHandler` on a `Bootstrap` client with `writerIdle`.

```ts twoslash
import {
  Bootstrap,
  IdleStateEvent,
  IdleStateHandler,
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Pings the server when the client has been quiet
 * @class
 */
export class KeepAlive extends InboundHandlerAdapter<string> {
  /**
   * Pings on writer idle, gives up on reader idle
   * @param context where this handler sits
   * @param event whatever was fired
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (!(event instanceof IdleStateEvent)) {
      context.fireUserEventTriggered(event)
      return
    }

    if (event.state === 'writer') context.writeAndFlush('ping\n')
    if (event.state === 'reader') void context.close()
  }

  /**
   * Answers pings and keeps pongs to itself
   * @param context where this handler sits
   * @param line one line of text
   */
  public override channelRead(context: HandlerContext, line: string): void {
    if (line === 'ping') {
      context.writeAndFlush('pong\n')
      return
    }

    if (line === 'pong') return
    context.fireChannelRead(line)
  }
}

await new Bootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline
      .addFirst<IdleStateHandler>(
        'idle',
        new IdleStateHandler({ writerIdle: 5_000, readerIdle: 20_000 }),
      )
      .addLast<LineBasedFrameDecoder>(
        'framer',
        new LineBasedFrameDecoder({ maxLength: 1024 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<KeepAlive>('keepalive', new KeepAlive())
  })
  .connect({ hostname: '127.0.0.1', port: 7000 })
```

The client hears a `pong` at least every five seconds. After 20 seconds of silence it closes, and a [`ReconnectingClient`](/guide/clients#reconnecting) can take it from there.

Keep the client's ping interval well under the server's read timeout, or a slow network makes healthy players look dead.

## Browsers and WebSocket

`WebSocketBootstrap` pings idle sockets through Bun and browsers answer automatically. `sendPings` is on by default, and `idleTimeout` (120 seconds) closes a silent socket. It's in seconds there because it goes straight to Bun.

Browser code can't see those pings. To spot a dead server quickly, send an application message on a `setInterval`. `IdleStateHandler` works on a WebSocket pipeline too.

## Other options

`childOptions` has two more settings that sound similar:

| Option        | What it does                                                                    |
| ------------- | ------------------------------------------------------------------------------- |
| `idleTimeout` | Bun closes the socket after this many milliseconds, rounded up to whole seconds |
| `keepAlive`   | Turns on TCP keep-alive, which the OS runs on timings of minutes to hours       |

`idleTimeout` closes with no error reaching your handlers and no chance to ping first.

## UDP and reliable UDP

Plain UDP has no connections. If an address is a player, track when you last heard from each one and drop the quiet ones on your own timer. The [UDP](/transports/udp) page has the basics.

[Reliable UDP](/transports/reliable) does this for you. Each side sends an empty packet after `keepalive` milliseconds without sending (1 second by default) and drops a peer it hasn't heard from in `timeout` milliseconds (10 seconds by default). Your handler gets a `PeerDisconnected` event with the reason `'timeout'`.

## Next

- [Rate limits](/recipes/limits) covers clients that send too much.
- [User events](/guide/handlers#user-events) explains how idle events travel through the pipeline.
- The other settings to check before going live are in [Safety limits](/scaling/safety).
