---
title: Migrating from node:net to Bun
description: 'Replace a node:net TCP server with Netify on Bun. Data events, hand rolled framing, timeouts and clients mapped to pipelines, codecs and handlers.'
---

# From node:net

A `node:net` server gives you a `data` event with whatever came off the socket. That might be half a message or three of them, and stitching them back together is your job. In Netify a [codec](/guide/codecs) sits in front of your handler and does it, so each call to your handler gets one whole message.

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

Say each message starts with a two byte length. The usual `node:net` server looks something like this:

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

In Netify, `LengthFieldBasedFrameDecoder` does the buffering and `LengthFieldPrepender` puts the length on everything you send.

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

The hand-written version has no `maxFrameLength`. If a client claims a 60 KB message and never sends it, that server buffers forever. The decoder rejects anything over the limit, sends a `DecoderError` to `exceptionCaught` and closes the connection.

`IdleStateHandler` replaces `socket.setTimeout`. After 30 seconds without a read it fires an event, and `MessageHandler` closes the connection when it gets one.

For protocols split by lines or delimiters, swap in `LineBasedFrameDecoder` or `DelimiterBasedFrameDecoder`. There's a line example in [Your first server](/guide/first-server#lines-of-text).

## Clients

`Bootstrap` builds client connections with the same pipelines. If a client has to come back after the server restarts, `ReconnectingClient` keeps retrying with a growing delay. Both are on the [TCP](/transports/tcp) page.

## Things to know

- Netify runs on Bun, on top of `Bun.listen` and `Bun.connect`. It doesn't run on Node.
- TLS goes in the bootstrap's `options`. There's no separate `tls` module, and the settings are listed under [TCP](/transports/tcp).
- Unix sockets use the same bootstraps with a `unix` path.
- `channel.pauseReads()` and `resumeReads()` take the place of `pause()` and `resume()`. Calls are counted, so reads only start again once every pause has a matching resume. Use them to [hold reads around async work](/guide/handlers#async-work).

## Next

- [Your first server](/guide/first-server), a Netify server from scratch
- [Codecs](/guide/codecs) for the other frame decoders
