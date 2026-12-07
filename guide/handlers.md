---
title: Handlers
description: 'Write Netify handlers that read and write messages, pass events on, catch errors and hold reads back around async work.'
---

# Handlers

Your server's logic lives in handlers, classes that react to what happens on a channel. This one writes back whatever it reads.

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

Most handlers extend `InboundHandlerAdapter`, which passes every event on to the next handler and lets you override the ones you care about. Two other base classes are worth knowing (the [reference](/reference/api#handlers) has the full list):

- `OutboundHandlerAdapter` lets you change or watch what goes out.
- `DuplexHandlerAdapter` works in both directions, which is what a codec needs.

`context` is the handler's place in the [pipeline](/guide/pipeline). Writing, closing and passing events on all go through it, and `context.channel` is the connection itself.

Handler methods run synchronously. `writeAndFlush` returns nothing, and the reply leaves once the read is done, in one write with every other reply to the same chunk of data (more on that under [Writing](/guide/how-it-works#writing)).

## The callbacks

Every inbound callback is optional.

| Callback                    | When it fires                                                  |
| --------------------------- | -------------------------------------------------------------- |
| `channelActive`             | Once, after the pipeline is set up and the connection is ready |
| `channelRead`               | Once for each message                                          |
| `channelReadComplete`       | After one socket chunk, or one burst of UDP packets, is read   |
| `channelWritabilityChanged` | When `channel.isWritable` flips                                |
| `userEventTriggered`        | When a handler fires an event of its own, like an idle notice  |
| `exceptionCaught`           | When a handler throws or rejects                               |
| `channelInactive`           | Once, after the socket has closed, if the channel was active   |

On a TCP channel the first handler gets raw `ByteBuf` chunks, which might hold half a message or several. Put a [codec](/guide/codecs) in front and your handler gets whole messages.

`handlerAdded` and `handlerRemoved` run as a handler goes into and comes out of a pipeline. They're a good place to start and stop timers. Leave `override` off them, since the base classes don't define them.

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

An event stops at your handler unless you pass it on with the matching `fire` method, like `fireChannelRead` for `channelRead`. It doesn't have to be the value you got. Decoders take in bytes and fire messages.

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

A message nobody takes reaches the end of the pipeline and gets logged at debug level. An error nobody handles gets logged as a warning. Neither closes the channel.

## Typed messages

The type parameter in `InboundHandlerAdapter<string>` is only a promise to the compiler. If an earlier handler passes on a `ByteBuf`, your `channelRead` gets it anyway. For a handler that only makes sense for one type, extend `SimpleInboundHandler` and write a type guard. Messages that pass it go to `messageReceived` and everything else carries on down the pipeline.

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

Several handlers can each pick their own type of message out of the same stream this way.

## Async work

Netify doesn't wait for a handler to finish. If `channelRead` returns a promise, the channel only watches it for a rejection to pass to `exceptionCaught`. The next message can arrive while your work is still running, and its reply can overtake yours. When order matters, pause reads before the first `await` and resume them once you're done.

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

Replies now go out in the order the requests came in. Later messages from this client wait in a queue while reads are paused, and no other connection slows down. Pauses are counted, so reads only start again once every `pauseReads` has a matching `resumeReads`. Put the resume in a `finally`. Otherwise a failed lookup leaves the channel paused for good.

If order doesn't matter, say a chat line saved to a database in the background, leave reads running. Still return the promise so a failure reaches `exceptionCaught`.

In a [dispatcher](/protocols/custom) from `@netifyjs/protocol` this happens automatically: an `@on` method that returns a promise holds back that client's later packets until it settles.

The channel has two promises of its own for async code. `await channel.flushed()` waits until the bytes written so far are on the socket and `await channel.writable()` waits for a slow reader to catch up. Both are described under [Waiting for the socket](/guide/how-it-works#waiting-for-the-socket).

## Writes and flushes

`context.write` queues a message and `context.flush` marks the queue as ready to send. Neither returns anything. Flushes made during a read go out together when the read is done, while flushes from a timer or another channel wait for the end of the event loop turn. Usually you'll call `writeAndFlush` and get both. A write that's never flushed stays queued.

If a client stops reading and more than `maxPendingBytes` (4 MiB by default) piles up unsent, the channel raises a `QueueFullError` and closes. When you send a lot, watch `channel.isWritable` or wait on `channel.writable()` to handle [backpressure](/guide/how-it-works#backpressure).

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

A callback that throws, or a promise from one that rejects, sends the error to `exceptionCaught`. It starts at the handler that threw and moves towards the end of the pipeline until a handler deals with it. Errors from outbound `write`, `flush` and `close` go the same way.

End every pipeline with a handler that catches errors. An uncaught one is logged as a warning and the connection stays open, unless it's the other end dropping the connection (`ECONNRESET` or `EPIPE`). Netify logs that at debug level and closes the channel.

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
  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    logger.warn({ err: error, channel: context.channel.id }, 'Channel failed')
    void context.close()
  }
}
```

Two kinds of error close the channel after `exceptionCaught` has run. One is a throw from a byte decoder (any `ByteToMessageDecoder`, every framer included), though message decoders further up leave the connection open. The other is a `QueueFullError` from a reader that fell too far behind.

## User events

Any value a handler sends down the pipeline with `context.fireUserEventTriggered(event)` is a user event. The first one you meet will probably be the `IdleStateEvent` that `IdleStateHandler` fires when a connection goes quiet.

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

`IdleStateHandler` goes first so it sees every read and write. It keeps firing as long as the channel stays quiet, with `event.first` false on the repeats. Writes only count as activity once they're flushed.

Your own events work the same way. Fire an instance of a class of yours, like a `LoggedIn` event after a player logs in, and check for it with `instanceof`. Don't forget to pass on anything you don't recognise, or later handlers never see it.

## Sharing a handler

A handler created inside the setup function is fresh for each connection, which is what you want when its fields track one connection, like this counter.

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

To share one instance, create it outside the setup function and add it to every pipeline. That's safe for handlers with no per-connection state, and sometimes sharing is the whole idea (a handler that owns a room's `ChannelGroup`, say). Netify doesn't mark handlers as shareable. Every decoder keeps state, as does every built-in handler that runs a timer, and each needs its own instance.

## Built-in handlers

Netify comes with a few handlers of its own, with their settings in the [options reference](/reference/options#handlers).

| Handler              | What it does                                                        |
| -------------------- | ------------------------------------------------------------------- |
| `ReadTimeoutHandler` | Raises a `ReadTimeoutError` and closes a connection that goes quiet |
| `IdleStateHandler`   | Fires an `IdleStateEvent` and leaves the decision to you            |
| `LoggingHandler`     | Logs every event that passes it at debug level                      |
| `OffloadHandler`     | Moves CPU-heavy messages to [worker threads](/scaling/workers)      |

On a public server, add `ReadTimeoutHandler` or `IdleStateHandler` with `addFirst` to drop dead connections. If all you want is to close, `ReadTimeoutHandler` is less code. With `IdleStateHandler` you can send a ping first or decide some other way. Idle time counts from the end of the last read, and each connection needs a new instance.

A `LoggingHandler` on each side of a codec is a quick way to compare what goes in with what comes out.

## Next

- [Pipelines](/guide/pipeline), for changing a pipeline while it runs
- [Spot dead connections](/recipes/heartbeats) puts idle detection to work
