---
title: Spot dead connections
description: 'Close TCP connections that go quiet with ReadTimeoutHandler or IdleStateHandler, send pings, keep clients alive and handle UDP.'
---

# Spot dead connections

When a phone loses signal or a laptop goes to sleep, the server usually gets no message to say the player has gone. TCP only notices once it tries to send and gives up, which can take many minutes. You can close those connections yourself after a few seconds of silence, and have clients send enough that a healthy connection never looks silent.

## Close after silence

If your clients send something every few seconds anyway, like game input, closing after a quiet spell is all you need.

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

`ReadTimeoutHandler` closes the connection if nothing arrives for 30 seconds. Before closing, it fires a `ReadTimeoutError` into `exceptionCaught`, and the error handler uses that to tell a timeout from a real failure. It goes in with `addFirst` so it sees every read before any decoder. Each connection needs its own, since it runs a timer for that connection.

## Ping first, then close

Some protocols have quiet stretches that are perfectly normal, like a player reading a menu, and closing straight away would drop them. `IdleStateHandler` lets you choose what happens. This one asks the client for a sign of life the first time it goes quiet and closes the second time.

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

After 15 quiet seconds, `IdleStateHandler` fires an `IdleStateEvent` with `first` set to true and the server sends `ping`. A live client answers with `pong`, the read resets the clock and nothing more happens. If another 15 seconds go by without a word, the event fires again with `first` false and the connection closes. Anything other than a ping or a pong carries on to the handlers after this one.

The handler passes on user events it doesn't recognise. Leave that out and later handlers never hear about things like a [`ShutdownEvent`](/recipes/shutdown).

`IdleStateHandler` also takes `writerIdle`, which fires when you haven't sent anything for a while, and `allIdle`, for when neither side has. Writes count once they've been flushed to the socket.

## Keeping a client alive

Clients can help too. If a client sends a small ping whenever it's been quiet for a few seconds, the server always hears from a healthy client and never needs to ask. The same `IdleStateHandler` works on a `Bootstrap` client with `writerIdle`.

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

It answers the server's pings the same way the server answers its own. Because every ping gets a `pong` back, the client hears something at least every five seconds. If it hears nothing for 20, the server or the network has gone and the client closes. A [`ReconnectingClient`](/guide/clients#reconnecting) can take it from there.

Pick timeouts that fit together. The client's ping interval has to be comfortably shorter than the server's read timeout, or a slow network makes healthy players look dead.

## Browsers and WebSocket

The native `WebSocketBootstrap` already pings idle sockets through Bun, and browsers answer automatically. `sendPings` is on by default, and `idleTimeout` (120 seconds by default) closes a socket that stays silent. It's in seconds there, because it goes straight to Bun.

Browser code can't see those pings. If the page needs to notice a dead server quickly, send an application message on a `setInterval` and treat a missing answer as a lost connection. `IdleStateHandler` works on a WebSocket pipeline too, if you'd like the server to run the same ping and close logic as on TCP.

## Other options

`childOptions` has two more settings that sound similar:

| Option        | What it does                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------- |
| `idleTimeout` | Bun closes the socket after this many milliseconds of silence, rounded up to whole seconds     |
| `keepAlive`   | Turns on TCP keep-alive, which the OS runs with timings of minutes to hours unless you tune it |

`idleTimeout` closes with no error reaching your handlers and no chance to ping first. The handlers above give you both.

## UDP and reliable UDP

Plain UDP has no connections to time out. If your protocol treats an address as a player, keep the time you last heard from each one and drop the ones that go quiet on a timer of your own (the [UDP](/transports/udp) page has the basics).

[Reliable UDP](/transports/reliable) handles this already. Each side sends an empty packet after `keepalive` milliseconds without sending (1 second by default) and drops a peer it hasn't heard from in `timeout` milliseconds (10 seconds by default). Your handler gets a `PeerDisconnected` event with the reason `'timeout'`.

## Next

- [Rate limits](/recipes/limits) covers clients that send too much.
- [User events](/guide/handlers#user-events) explains how idle events travel through the pipeline.
- The other settings to check before going live are in [Safety limits](/scaling/safety).
