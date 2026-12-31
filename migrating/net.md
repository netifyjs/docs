---
title: Migrating from node:net to Bun
description: 'Replace a node:net TCP server with Netify on Bun. Data events, hand rolled framing, timeouts and clients mapped to pipelines, codecs and handlers.'
---

# From node:net

A `node:net` `data` event can hold half a message or three. In Netify a [codec](/guide/codecs) in front of your handler gives it one whole message at a time.

## What maps to what

| node:net                | Netify                               |
| ----------------------- | ------------------------------------ |
| `net.createServer()`    | `new ServerBootstrap()`              |
| `server.listen(port)`   | `.bind({ port })`                    |
| `socket.on('data')`     | `channelRead`, after a frame decoder |
| `socket.write(data)`    | `context.writeAndFlush(data)`        |
| `socket.on('close')`    | `channelInactive`                    |
| `socket.on('error')`    | `exceptionCaught`                    |
| `socket.setTimeout(ms)` | `IdleStateHandler`                   |
| `socket.end()`          | `context.close()`                    |
| `socket.pause()`        | `channel.pauseReads()`               |
| `net.connect(port)`     | `new Bootstrap().connect({ port })`  |
| `node:cluster`          | [`Cluster`](/scaling/clustering)     |

## A length prefixed server

Say each message starts with a two byte length. A `node:net` server looks something like this:

```ts
net
  .createServer((socket) => {
    let pending = Buffer.alloc(0)

    socket.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk])

      while (pending.length >= 2) {
        const length = pending.readUInt16BE(0)
        if (pending.length < 2 + length) break

        const message = pending.subarray(2, 2 + length)
        pending = pending.subarray(2 + length)
        handle(socket, message)
      }
    })
  })
  .listen(9000)
```

In Netify, `LengthFieldBasedFrameDecoder` does the buffering and `LengthFieldPrepender` adds the length to everything you send.

```ts twoslash
import {
  ByteBuf,
  IdleStateEvent,
  IdleStateHandler,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  ServerBootstrap,
  SimpleInboundHandler,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Answers each message and drops quiet clients
 * @class
 */
class MessageHandler extends SimpleInboundHandler<ByteBuf> {
  /**
   * Takes whole frames
   * @param message whatever the decoder passed on
   */
  protected override accepts(message: unknown): message is ByteBuf {
    return message instanceof ByteBuf
  }

  /**
   * Replies with the size
   * @param context the connection
   * @param message one message, without its length
   */
  protected override messageReceived(
    context: HandlerContext,
    message: ByteBuf,
  ): void {
    context.writeAndFlush(
      ByteBuf.fromString(`got ${String(message.readableBytes)} bytes`),
    )
  }

  /**
   * Hangs up on clients that go quiet
   * @param context the connection
   * @param event a user event
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (event instanceof IdleStateEvent) void context.close()
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<IdleStateHandler>(
        'idle',
        new IdleStateHandler({ readerIdle: 30_000 }),
      )
      .addLast<LengthFieldBasedFrameDecoder>(
        'decoder',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 4096,
          lengthFieldLength: 2,
          initialBytesToStrip: 2,
        }),
      )
      .addLast<LengthFieldPrepender>(
        'prepender',
        new LengthFieldPrepender({ lengthFieldLength: 2 }),
      )
      .addLast<MessageHandler>('messages', new MessageHandler())
  })
  .bind({ port: 9000 })
```

The hand-written version buffers forever if a client claims a 60 KB message and never sends it. The decoder rejects anything over `maxFrameLength`, sends a `DecoderError` to `exceptionCaught` and closes the connection.

`IdleStateHandler` fires an event after 30 seconds without a read, and `MessageHandler` closes the connection.

For lines or delimiters, use `LineBasedFrameDecoder` or `DelimiterBasedFrameDecoder`. There's a line example in [Your first server](/guide/first-server#lines-of-text).

Your server can stay on Node.js 22.15 or newer, or move to Bun. The code is the same on both.

## Pausing reads

`channel.pauseReads()` and `resumeReads()` replace `pause()` and `resume()`. Calls are counted, so reads start again once every pause has a resume. Use them to [hold reads around async work](/guide/handlers#async-work).

## TLS and Unix sockets

TLS goes in the bootstrap's `options`, listed under [TCP](/transports/tcp). Unix sockets use the same bootstraps with a `unix` path.

## Clients

`Bootstrap` builds client connections with the same pipelines. `ReconnectingClient` keeps retrying with a growing delay. Both are on the [TCP](/transports/tcp) page.

## Next

- [Your first server](/guide/first-server), a Netify server from scratch
- [Codecs](/guide/codecs) for the other frame decoders
