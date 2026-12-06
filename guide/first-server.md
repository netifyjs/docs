---
title: Your first TCP server in Bun
description: 'Build a TCP echo server and client in Bun with Netify, then change the server to read lines of text.'
---

# Your first server

The first server here echoes back whatever it receives. After a client for it, the server learns to read lines of text and ends up as a small chat room. Netify needs to be [installed](/guide/installation) first.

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

Run it, and connect from a second terminal with `nc`:

```sh
bun server.ts
nc localhost 9000
```

Whatever you type into `nc` comes straight back.

Netify calls each client connection a channel. When a client connects, `ServerBootstrap` passes the new channel to the function you gave `childHandler`, and that function builds the channel's pipeline (the list of handlers its data passes through). Here that's a single `EchoServerHandler`, created fresh for every connection. It makes no difference yet. But once a handler remembers something about its connection, like a player name, a shared instance would mix that up between clients. Create handlers inside the setup function. Sharing is only safe for handlers that keep no state.

`InboundHandlerAdapter` passes every event along to the next handler, and you override the ones you care about. `channelRead` runs each time data arrives. At the front of a TCP pipeline that data is a `ByteBuf` (Netify's byte buffer) holding whatever came off the socket. Writing it straight back works because the socket takes a `ByteBuf` or a `Uint8Array` as it is.

`writeAndFlush` doesn't wait for the bytes to go out. It queues the reply, and once the current read is done Netify sends it in one socket write along with any other replies to the same chunk of data. The details of that timing are in [How it works](/guide/how-it-works#writing).

Errors from any handler end up in `exceptionCaught`. Give the last handler in every pipeline one, because otherwise errors get logged and the connection stays open.

`bind` resolves once the server is listening, on every network interface if you leave out `hostname`. In tests, `port: 0` asks the OS for any free port and `server.port` tells you which one you got.

## A client

On the client side you use `Bootstrap`. The setup function goes to `handler` this time, and you call `connect` where the server called `bind`.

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

`channelActive` runs once the connection is up and the pipeline is built. It's a good spot for a greeting or a handshake. The greeting isn't sent from inside a read, so it goes out at the end of the current event loop turn.

If nothing is listening on the port, `connect` rejects with the socket error in its `cause`.

## Closing

`channel.close()` hangs up one connection. `server.close()` stops listening and closes every open connection, resolving after the last one has gone.

```ts twoslash
import { ServerBootstrap, type Channel } from '@netifyjs/netify'

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {})
  .bind({ port: 0 })
// ---cut---
await server.close()
await server.closed
```

Each channel sends whatever it still has queued before its socket ends. `close()` settles once every `channelInactive` has run, and so does `server.closed`.

To give clients a chance to say goodbye, call `server.shutdownGracefully(timeout)`. It stops listening and sends a `ShutdownEvent` through every pipeline so your handlers can wrap up and close themselves. Anything still open when the timeout runs out gets closed anyway.

## Lines of text

TCP gives you a stream of bytes with no idea where one message ends and the next begins. If a client sends `hello\n` and then `world\n`, you might get both in one read, one per read, or `hello\nwor` followed by `ld\n`. The echo server doesn't care. Nearly every real protocol does, and that's what codecs in front of your handler are for.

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

Type a line into `nc` now and it comes back in capitals.

`LineBasedFrameDecoder` holds on to bytes until it has a whole line and `StringDecoder` turns that line into a `string`. Your handler gets one `string` per line. Going out, `StringEncoder` turns the strings you write back into bytes.

Incoming data runs top to bottom, from the framer down to `ShoutHandler`, and writes travel back up. The encoder has to sit before the handler that writes. Put it after and your strings never pass through it, and the socket rejects a plain `string`.

Most handlers after a decoder should extend `SimpleInboundHandler`, as `ShoutHandler` does. Messages that pass its `accepts` check arrive in `messageReceived` already typed. Anything else carries on down the pipeline.

The framer strips the line ending, so the reply adds `\n` back. Always set `maxLength`, or a client that never sends a newline makes the server buffer forever. A longer line raises a `DecoderError` that reaches `exceptionCaught`, and the connection closes. There are a few other [safety limits](/scaling/safety) worth setting too.

## Talking to everyone

A `ChannelGroup` holds a set of channels and writes to all of them in one call, and a channel that closes drops out automatically. This handler passes each line on to everyone else in a chat room.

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

Create one `ChannelGroup` outside `childHandler` and pass it to each new `ChatHandler` so every connection shares the room, with the same framer and string codecs as `ShoutHandler` in front. Open two `nc` windows and a line typed in one shows up in the other.

## Next

- The [tutorial](/tutorial/) builds a full game server, starting with a chat server like this one
- [How it works](/guide/how-it-works) explains channels, pipelines and flushing
- [Handlers](/guide/handlers) for everything else a handler can do
