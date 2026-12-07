---
title: Handlers
description: 'Write Netify handlers that read and write messages, pass events on, catch errors and hold reads back around async work.'
---

# Handlers

Handlers are classes that react to what happens on a channel. This one writes back whatever it reads.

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

`InboundHandlerAdapter` passes every event on, and you override the ones you need. The [reference](/reference/api#handlers) lists the rest:

- `OutboundHandlerAdapter` changes or watches what goes out.
- `DuplexHandlerAdapter` works both ways, as a codec does.

`context` is the handler's place in the [pipeline](/guide/pipeline). You write, close and pass events on through it, and `context.channel` is the connection.

Handler methods run synchronously. `writeAndFlush` returns nothing, and replies to one chunk leave in one write once the read is done. There's more under [Writing](/guide/how-it-works#writing).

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

On TCP the first handler gets raw `ByteBuf` chunks that can hold half a message or several. A [codec](/guide/codecs) in front gives you whole messages.

`handlerAdded` and `handlerRemoved` run as a handler joins and leaves a pipeline. Leave `override` off them, since the base classes don't define them.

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

An event stops at your handler unless you pass it on with the matching `fire` method, like `fireChannelRead`. You can pass on a different value.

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

A message nobody takes is logged at debug level. An error nobody handles is logged as a warning. Neither closes the channel.

## Typed messages

The type in `InboundHandlerAdapter<string>` isn't checked at runtime. If an earlier handler passes on a `ByteBuf`, `channelRead` gets it anyway. `SimpleInboundHandler` takes a type guard. Messages that pass go to `messageReceived` and the rest carry on down the pipeline.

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

## Async work

Netify doesn't wait for a returned promise. It only passes a rejection to `exceptionCaught`. The next message can arrive meanwhile and its reply can overtake yours. When order matters, pause reads before the first `await`.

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

Later messages from this client queue while reads are paused. Other connections carry on. Pauses are counted, so reads resume once every `pauseReads` has its `resumeReads`. Put the resume in a `finally`, or a failed lookup leaves the channel paused for good.

If order doesn't matter, leave reads running. Still return the promise so a failure reaches `exceptionCaught`.

In a [dispatcher](/protocols/custom) from `@netifyjs/protocol`, an `@on` method that returns a promise holds back that client's later packets until it settles.

`await channel.flushed()` waits until the bytes are on the socket and `await channel.writable()` waits for a slow reader. Both are under [Waiting for the socket](/guide/how-it-works#waiting-for-the-socket).

## Writes and flushes

`context.write` queues a message and `context.flush` sends the queue. Neither returns anything. Flushes during a read go out when the read is done, and others at the end of the event loop turn. A write that's never flushed stays queued.

Past `maxPendingBytes` (4 MiB) unsent, the channel raises a `QueueFullError` and closes. When you send a lot, watch `channel.isWritable` or wait on `channel.writable()` for [backpressure](/guide/how-it-works#backpressure).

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

A throw or a rejected promise goes to `exceptionCaught`, moving towards the end of the pipeline until a handler overrides it. Errors from outbound `write`, `flush` and `close` do too.

End every pipeline with a handler that catches errors. An uncaught one is logged as a warning and the connection stays open. A peer dropping the connection (`ECONNRESET` or `EPIPE`) is logged at debug level and closes the channel.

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

Two errors close the channel after `exceptionCaught` runs. One is a throw from a byte decoder, meaning any `ByteToMessageDecoder` including every framer. Message decoders leave the connection open. The other is a `QueueFullError`.

## User events

`context.fireUserEventTriggered(event)` sends any value down the pipeline. `IdleStateHandler` uses it to fire an `IdleStateEvent` when a connection goes quiet.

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

`IdleStateHandler` goes first to see every read and write. It keeps firing while the channel stays quiet, with `event.first` false on repeats. Writes count as activity once they're flushed.

For your own events, fire an instance of your own class and check it with `instanceof`. Pass on anything you don't recognise, or later handlers never see it.

## Sharing a handler

A handler created inside the setup function is fresh for each connection, which is what a counter like this needs.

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

To share one instance, create it outside the setup function. That's safe for handlers with no per-connection state, like one that owns a room's `ChannelGroup`. Netify doesn't mark handlers as shareable. Every decoder and every built-in handler with a timer needs its own instance.

## Built-in handlers

Their settings are in the [options reference](/reference/options#handlers).

| Handler              | What it does                                                        |
| -------------------- | ------------------------------------------------------------------- |
| `ReadTimeoutHandler` | Raises a `ReadTimeoutError` and closes a connection that goes quiet |
| `IdleStateHandler`   | Fires an `IdleStateEvent` and leaves the decision to you            |
| `LoggingHandler`     | Logs every event that passes it at debug level                      |
| `OffloadHandler`     | Moves CPU-heavy messages to [worker threads](/scaling/workers)      |

On a public server, add `ReadTimeoutHandler` or `IdleStateHandler` with `addFirst` to drop dead connections. `IdleStateHandler` lets you ping first. Idle time counts from the end of the last read, and each connection needs a new instance.

A `LoggingHandler` on each side of a codec shows what goes in and what comes out.

## Next

- [Pipelines](/guide/pipeline), for changing a pipeline while it runs
- [Spot dead connections](/recipes/heartbeats) puts idle detection to work
