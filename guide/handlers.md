---
title: Handlers
description: 'Write Netify handlers that read and write messages, pass events on, catch errors and hold reads back around async work.'
---

# Handlers

A handler is a class that reacts to what happens on a channel. This one writes back whatever it reads.

::: code-group

```ts twoslash [src/handlers/echo/index.ts]
import {
  InboundHandlerAdapter,
  type ByteBuf,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Sends every message back
 * @class
 */
export class EchoHandler extends InboundHandlerAdapter<ByteBuf> {
  /**
   * Writes the message back
   * @param context where this handler sits
   * @param message what came in
   */
  public override channelRead(context: HandlerContext, message: ByteBuf): void {
    context.writeAndFlush(message)
  }
}
```

:::

`InboundHandlerAdapter` passes every event along, and you override the ones you care about. Most handlers extend it. `OutboundHandlerAdapter` lets you change or watch what goes out, and `DuplexHandlerAdapter` works both ways, like a codec. The handler types are in the [reference](/reference/api#handlers).

`context` is the handler's place in the [pipeline](/guide/pipeline). You write, close and pass events on through it. `context.channel` is the connection.

Handler methods run synchronously. `writeAndFlush` returns nothing, and the reply leaves in one write with every other reply from the same read once the read is done. [How it works](/guide/how-it-works#writing) has the details.

## The callbacks

All the inbound callbacks are optional.

| Callback                    | When it fires                                                  |
| --------------------------- | -------------------------------------------------------------- |
| `channelActive`             | Once, after the pipeline is set up and the connection is ready |
| `channelRead`               | Once for each message                                          |
| `channelReadComplete`       | After the messages from one socket chunk have all been read    |
| `channelWritabilityChanged` | When `channel.isWritable` flips                                |
| `userEventTriggered`        | When a handler fires an event of its own, like an idle notice  |
| `exceptionCaught`           | When a handler throws or rejects                               |
| `channelInactive`           | Once, after the socket has closed, if the channel was active   |

The first handler on a TCP channel gets raw `ByteBuf` chunks, which might hold half a message or several. Put a [codec](/guide/codecs) in front and your handler gets whole messages.

`handlerAdded` and `handlerRemoved` run as a handler goes into and out of a pipeline, which makes them the place for timers. Leave `override` off them, because the base classes don't define them.

```ts twoslash
import { InboundHandlerAdapter, type HandlerContext } from '@netifyjs/netify'

/**
 * Sends a ping every second
 * @class
 */
export class PingHandler extends InboundHandlerAdapter<unknown> {
  /**
   * The ping timer, or null
   */
  private timer: Timer | null

  /**
   * Starts with no timer
   */
  public constructor() {
    super()

    this.timer = null
  }

  /**
   * Starts the timer
   * @param context where this handler sits
   */
  public handlerAdded(context: HandlerContext): void {
    this.timer = setInterval((): void => {
      context.writeAndFlush('ping\n')
    }, 1000)
  }

  /**
   * Stops the timer
   */
  public handlerRemoved(): void {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
  }
}
```

## Passing events on

An event stops at your handler unless you pass it on with the matching `fire` method, like `fireChannelRead` for `channelRead`. You can pass on a different value than you got, which is how decoders turn bytes into messages.

```ts twoslash
import { InboundHandlerAdapter, type HandlerContext } from '@netifyjs/netify'

/**
 * Drops empty lines and trims the rest
 * @class
 */
export class TrimHandler extends InboundHandlerAdapter<string> {
  /**
   * Passes on the trimmed line
   * @param context where this handler sits
   * @param line one line of text
   */
  public override channelRead(context: HandlerContext, line: string): void {
    const trimmed = line.trim()
    if (trimmed === '') return

    context.fireChannelRead(trimmed)
  }
}
```

Messages nobody takes reach the end of the pipeline and get logged at debug level. Unhandled errors get logged as warnings. Neither closes the channel.

## Typed messages

The type parameter on `InboundHandlerAdapter<string>` is only for the compiler. If an earlier handler passes on a `ByteBuf`, your `channelRead` gets it anyway. For a handler that only makes sense for one type, extend `SimpleInboundHandler` and write a type guard. Matching messages go to `messageReceived` and the rest carry on.

```ts twoslash
import { SimpleInboundHandler, type HandlerContext } from '@netifyjs/netify'

/**
 * Answers chat lines
 * @class
 */
export class ChatHandler extends SimpleInboundHandler<string> {
  /**
   * Takes strings
   * @param message what came in
   */
  protected accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  /**
   * Sends the line back in capitals
   * @param context where this handler sits
   * @param line one line of text
   */
  protected messageReceived(context: HandlerContext, line: string): void {
    context.writeAndFlush(`${line.toUpperCase()}\n`)
  }
}
```

This works well when several handlers each pick their own type out of one stream.

## Async work

Netify doesn't wait for a handler. If `channelRead` returns a promise, the channel only watches it for a rejection, which goes to `exceptionCaught`. The next message can arrive while your work is still running, and its reply can overtake yours. When order matters, pause reads before the first `await` and resume them once you're done.

```ts twoslash
import { InboundHandlerAdapter, type HandlerContext } from '@netifyjs/netify'

/**
 * Looks up the player for each request
 * @class
 */
export class LookupHandler extends InboundHandlerAdapter<string> {
  /**
   * Finds the player and sends the name back
   * @param context where this handler sits
   * @param id whose it is
   */
  public override async channelRead(
    context: HandlerContext,
    id: string,
  ): Promise<void> {
    const channel = context.channel
    channel.pauseReads()

    try {
      const response = await fetch(`http://localhost:8080/players/${id}`)
      context.writeAndFlush(`${await response.text()}\n`)
    } finally {
      channel.resumeReads()
    }
  }
}
```

Replies go out in request order. While reads are paused, later messages from this client wait in order and only this connection slows down. Pauses are counted, and reads start again once every `pauseReads` has its `resumeReads`. Put the resume in a `finally`, or a failed lookup leaves the channel paused for good.

Leave reads running when order doesn't matter, like a chat line saved to a database in the background. Return the promise anyway, and a failure still reaches `exceptionCaught`.

A dispatcher from `@netifyjs/protocol` does the pausing for you. An `@on` method that returns a promise holds that client's later packets until it settles. See [Custom protocols](/protocols/custom).

Two more promises help with async code. `await channel.flushed()` waits until the bytes written so far are on the socket, and `await channel.writable()` waits until a slow reader has caught up. Both are covered in [How it works](/guide/how-it-works#waiting-for-the-socket).

## Writes and flushes

`context.write` queues a message and `context.flush` marks the queue to go out. Neither returns anything. Flushes during a read go out together when the read is done, and flushes from a timer or another channel go out at the end of the turn. `writeAndFlush` is the usual way to send. A write nobody flushes stays queued.

Past `maxPendingBytes` (4 MiB by default) of unsent bytes, the channel raises a `QueueFullError` and closes. Watch `channel.isWritable` or wait on `channel.writable()` when you send a lot. See [Backpressure](/guide/how-it-works#backpressure).

An outbound handler overrides `write` and passes the message on with `context.write`.

```ts twoslash
import {
  ByteBuf,
  OutboundHandlerAdapter,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Counts the bytes that go out
 * @class
 */
export class ByteCounter extends OutboundHandlerAdapter<unknown> {
  /**
   * Bytes written so far
   */
  public written: number

  /**
   * Starts at zero
   */
  public constructor() {
    super()

    this.written = 0
  }

  /**
   * Counts the bytes and passes the write on
   * @param context where this handler sits
   * @param message what came in
   */
  public override write(context: HandlerContext, message: unknown): void {
    if (message instanceof ByteBuf) this.written += message.readableBytes

    context.write(message)
  }
}
```

## Errors

When a callback throws, or a promise it returned rejects, the error goes to `exceptionCaught`. It starts with the handler that threw and moves towards the end of the pipeline until something handles it. Errors from outbound `write`, `flush` and `close` go the same way. End every pipeline with a handler that does. An error nothing handles is logged as a warning. The one exception is the other end dropping the connection, which shows up as `ECONNRESET` or `EPIPE`. Netify closes the channel and logs that at debug level.

```ts twoslash
import {
  ConsoleLogger,
  InboundHandlerAdapter,
  type HandlerContext,
} from '@netifyjs/netify'

const logger = new ConsoleLogger()

/**
 * Logs errors and drops the peer
 * @class
 */
export class ErrorHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Logs what went wrong and closes
   * @param context where this handler sits
   * @param error what went wrong
   */
  public override exceptionCaught(context: HandlerContext, error: unknown): void {
    logger.warn({ err: error, channel: context.channel.id }, 'Channel failed')
    void context.close()
  }
}
```

Some errors close the channel on their own once `exceptionCaught` has run. A decoder that throws does, and so does a `QueueFullError` from a reader that fell too far behind.

## User events

A user event is any value a handler sends down the pipeline with `context.fireUserEventTriggered(event)`. You'll probably meet them first through `IdleStateHandler`, which fires an `IdleStateEvent` when a connection goes quiet.

```ts twoslash
import {
  IdleStateEvent,
  IdleStateHandler,
  InboundHandlerAdapter,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Drops clients that go quiet
 * @class
 */
export class ReaperHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Closes the channel on reader idle
   * @param context where this handler sits
   * @param event whatever was fired
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (event instanceof IdleStateEvent && event.state === 'reader') {
      void context.close()
    }
  }
}

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addFirst<IdleStateHandler>(
        'idle',
        new IdleStateHandler({ readerIdle: 30_000 }),
      )
      .addLast<ReaperHandler>('reaper', new ReaperHandler())
  })
  .bind({ port: 7000 })
```

`IdleStateHandler` goes first so it sees every read and write. It keeps firing while the channel stays quiet, with `event.first` false on repeats. Writes only count as activity once flushed.

Your own events work the same way. Fire an instance of your own class, like a `LoggedIn` event after a player authenticates, and check for it with `instanceof`. Pass on anything you don't recognise, or later handlers never see it.

## Sharing a handler

Handlers created inside the setup function are fresh for each connection. You want that for anything with fields that track a single connection.

```ts twoslash
import {
  InboundHandlerAdapter,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Counts the messages on one channel
 * @class
 */
export class CountHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Messages so far
   */
  private count: number

  /**
   * Starts at zero
   */
  public constructor() {
    super()

    this.count = 0
  }

  /**
   * Counts the message and passes it on
   * @param context where this handler sits
   * @param message what came in
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    this.count += 1

    context.fireChannelRead(message)
  }
}

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<CountHandler>('count', new CountHandler())
  })
  .bind({ port: 7000 })
```

To share one instance, build it outside the setup function and add it in every pipeline. Only do that for handlers with no per-connection state, or when sharing is the point, like a handler that owns a room's `ChannelGroup`. Netify doesn't mark handlers as shareable. Every decoder, and every built-in handler that runs a timer, keeps state and needs its own instance.

## Built-in handlers

On a public server, add `IdleStateHandler` or `ReadTimeoutHandler` with `addFirst` to drop dead connections. If you only want to close, `ReadTimeoutHandler` is shorter. It raises a `ReadTimeoutError` and closes with no handler of your own. `IdleStateHandler` lets you send a ping first or decide for yourself. Idle time counts from the end of the last read. Make a new one for each connection.

`LoggingHandler` logs every event that passes it at debug level. Put one each side of a codec to see what goes in and what comes out. `OffloadHandler` moves CPU-heavy messages to worker threads, covered in [Worker threads](/scaling/workers). Settings for all of them are in the [options reference](/reference/options#handlers).
