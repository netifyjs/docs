---
title: Your first TCP server in Bun
description: 'Build a TCP echo server and client on Bun or Node.js with Netify, then change the server to read lines of text.'
---

# Your first server

You'll build an echo server, a client for it, then a small chat room. Netify needs to be [installed](/guide/installation) first.

## An echo server

::: code-group

```ts twoslash [server.ts]
import {
  ConsoleLogger,
  InboundHandlerAdapter,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const logger = new ConsoleLogger()

/**
 * Sends back whatever bytes it gets
 * @class
 */
class EchoServerHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Sends the bytes back
   * @param context where this handler sits
   * @param message bytes that came in
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.writeAndFlush(message)
  }

  /**
   * Logs the error and hangs up
   * @param context where this handler sits
   * @param error what went wrong
   */
  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    logger.warn({ err: error }, 'Channel failed')
    void context.close()
  }
}

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<EchoServerHandler>('echo', new EchoServerHandler())
  })
  .bind({ hostname: '127.0.0.1', port: 9000 })

console.log(`Echo server on ${String(server.port)}`)
```

:::

Run it and connect from a second terminal:

```sh
bun server.ts
nc localhost 9000
```

Whatever you type comes straight back.

Each connection is a channel. `childHandler` gets each new channel and builds its pipeline, the list of handlers its data passes through. Create handlers inside that function. A shared instance would mix up state, like a player name, between clients.

`InboundHandlerAdapter` passes every event on, and you override the ones you need. `channelRead` gets a `ByteBuf` (Netify's byte buffer) of whatever came off the socket. The socket takes a `ByteBuf` or a `Uint8Array` as it is.

`writeAndFlush` queues the reply without waiting. Replies to one chunk of data go out in one socket write. The timing is in [How it works](/guide/how-it-works#writing).

Errors from any handler reach `exceptionCaught`. Without one, errors are logged and the connection stays open.

`bind` resolves once the server is listening. Without `hostname` it listens on every interface. `port: 0` picks any free port, and `server.port` tells you which.

## A client

A client uses `Bootstrap`, with `handler` and `connect` in place of `childHandler` and `bind`.

::: code-group

```ts twoslash [client.ts]
import {
  Bootstrap,
  ByteBuf,
  InboundHandlerAdapter,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Says hello and waits for the echo
 * @class
 */
class EchoClientHandler extends InboundHandlerAdapter<unknown> {
  /**
   * The echoed text
   */
  public readonly reply: Promise<string>

  /**
   * Resolves the reply
   */
  private readonly replying: PromiseWithResolvers<string>

  /**
   * Sets up the reply promise
   */
  public constructor() {
    super()

    this.replying = Promise.withResolvers<string>()
    this.reply = this.replying.promise
  }

  /**
   * Sends the greeting
   * @param context where this handler sits
   */
  public override channelActive(context: HandlerContext): void {
    context.writeAndFlush(ByteBuf.fromString('Hello, netify'))
  }

  /**
   * Takes the first reply
   * @param context where this handler sits
   * @param message bytes that came in
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (message instanceof ByteBuf) this.replying.resolve(message.toString())
  }
}

const client = new EchoClientHandler()
const channel = await new Bootstrap()
  .handler((child: Channel): void => {
    child.pipeline.addLast<EchoClientHandler>('client', client)
  })
  .connect({ hostname: '127.0.0.1', port: 9000 })

console.log(`Reply: ${await client.reply}`)
await channel.close()
```

:::

With the server still running, `bun client.ts` prints `Reply: Hello, netify`.

`channelActive` runs once the connection is up and the pipeline is built. A write there goes out at the end of the event loop turn.

If nothing is listening, `connect` rejects with the socket error in its `cause`.

## Closing

`channel.close()` hangs up one connection. `server.close()` stops listening and closes them all.

```ts twoslash
import { ServerBootstrap, type Channel } from '@netifyjs/netify'

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {})
  .bind({ port: 0 })
// ---cut---
await server.close()
await server.closed
```

Each channel sends what's queued before its socket ends. `close()` and `server.closed` settle once every `channelInactive` has run.

`server.shutdownGracefully(timeout)` stops listening and sends a `ShutdownEvent` through every pipeline for your handlers to close themselves. Anything still open after the timeout is closed anyway.

## Lines of text

TCP is a stream with no message boundaries. `hello\n` then `world\n` can arrive as `hello\nwor` and `ld\n`. Codecs in front of your handler sort that out.

::: code-group

```ts twoslash [server.ts]
import {
  LineBasedFrameDecoder,
  ServerBootstrap,
  SimpleInboundHandler,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Shouts each line back
 * @class
 */
class ShoutHandler extends SimpleInboundHandler<string> {
  /**
   * Takes strings
   * @param message what came in
   */
  protected override accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  /**
   * Sends the line back in capitals
   * @param context where this handler sits
   * @param line one line of text
   */
  protected override messageReceived(
    context: HandlerContext,
    line: string,
  ): void {
    context.writeAndFlush(`${line.toUpperCase()}\n`)
  }
}

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineBasedFrameDecoder>(
        'framer',
        new LineBasedFrameDecoder({ maxLength: 1024 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<ShoutHandler>('shout', new ShoutHandler())
  })
  .bind({ port: 9000 })
```

:::

Lines now come back in capitals.

`LineBasedFrameDecoder` waits for a whole line and `StringDecoder` turns it into a `string`. `StringEncoder` turns what you write back into bytes.

Incoming data runs top to bottom and writes travel back up. The encoder has to sit before the handler that writes, or the socket gets a plain `string` and rejects it.

`SimpleInboundHandler` hands messages that pass `accepts` to `messageReceived`, already typed. Anything else carries on down the pipeline.

The framer strips the line ending, so the reply adds `\n` back. Always set `maxLength`, or a client with no newline makes the server buffer forever. A longer line raises a `DecoderError` and the connection closes. There are other [safety limits](/scaling/safety) worth setting too.

## Talking to everyone

A `ChannelGroup` writes to a set of channels in one call. Closed channels drop out on their own.

```ts twoslash
import {
  ChannelGroup,
  SimpleInboundHandler,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Passes each line on to everyone else
 * @class
 */
export class ChatHandler extends SimpleInboundHandler<string> {
  /**
   * Everyone connected
   */
  private readonly room: ChannelGroup

  /**
   * @param room where they're chatting
   */
  public constructor(room: ChannelGroup) {
    super()

    this.room = room
  }

  /**
   * Adds the newcomer to the room
   * @param context where this handler sits
   */
  public override channelActive(context: HandlerContext): void {
    this.room.add(context.channel)
  }

  /**
   * Takes strings
   * @param message what came in
   */
  protected override accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  /**
   * Sends the line to everyone but the sender
   * @param context where this handler sits
   * @param line one line of text
   */
  protected override messageReceived(
    context: HandlerContext,
    line: string,
  ): void {
    const relayed = `[#${String(context.channel.id)}] ${line}\n`

    this.room.writeAndFlush(relayed, ChannelGroup.except(context.channel))
  }
}
```

Create one `ChannelGroup` outside `childHandler` and pass it to each `ChatHandler`, with the same codecs as `ShoutHandler` in front. A line typed in one `nc` window shows up in the other.

## Next

- The [tutorial](/tutorial/) builds a full game server, starting with a chat server like this one
- [How it works](/guide/how-it-works) explains channels, pipelines and flushing
- [Handlers](/guide/handlers) for everything else a handler can do
