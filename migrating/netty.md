---
title: Migrating from Netty to Bun
description: 'Netify brings Netty channels, pipelines, handlers and codecs to Bun and TypeScript. The class names, what changed and how to port a handler.'
---

# From Netty

A Netify server fits together the way a Netty one does. Each connection is a channel with a pipeline, and the handlers in that pipeline see every read, write and state change.

## Names

Most class names carry over. These are the ones that changed:

| Netty                           | Netify                   |
| ------------------------------- | ------------------------ |
| `ChannelPipeline`               | `Pipeline`               |
| `ChannelHandlerContext`         | `HandlerContext`         |
| `ChannelInboundHandlerAdapter`  | `InboundHandlerAdapter`  |
| `ChannelOutboundHandlerAdapter` | `OutboundHandlerAdapter` |
| `ChannelDuplexHandler`          | `DuplexHandlerAdapter`   |
| `SimpleChannelInboundHandler`   | `SimpleInboundHandler`   |
| `ChannelInitializer`            | A setup function         |
| `ChannelFuture` from a write    | `channel.flushed()`      |
| `closeFuture()`                 | `channel.closed`         |
| `config().setAutoRead(false)`   | `channel.pauseReads()`   |
| `EventLoop`                     | Bun's event loop         |

`ServerBootstrap`, `Bootstrap`, `ChannelGroup`, `ByteBuf`, `AttributeKey`, `IdleStateHandler` and the frame decoders keep their Netty names.

## A handler, side by side

An echo server with length framing looks like this in Netty:

```java
public class EchoHandler extends ChannelInboundHandlerAdapter {
  @Override
  public void channelRead(ChannelHandlerContext ctx, Object msg) {
    ctx.write(msg);
  }

  @Override
  public void channelReadComplete(ChannelHandlerContext ctx) {
    ctx.flush();
  }
}

new ServerBootstrap()
  .group(boss, workers)
  .channel(NioServerSocketChannel.class)
  .childHandler(new ChannelInitializer<SocketChannel>() {
    @Override
    public void initChannel(SocketChannel ch) {
      ch.pipeline()
        .addLast(new LengthFieldBasedFrameDecoder(4096, 0, 2, 0, 2))
        .addLast(new LengthFieldPrepender(2))
        .addLast(new EchoHandler());
    }
  })
  .bind(9000).sync();
```

And the same server in Netify:

```ts twoslash
import {
  InboundHandlerAdapter,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Bounces each frame back
 * @class
 */
class EchoHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Queues the frame
   * @param context the connection
   * @param message one whole frame
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.write(message)
  }

  /**
   * Sends the batch
   * @param context the connection
   */
  public override channelReadComplete(context: HandlerContext): void {
    context.flush()
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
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
      .addLast<EchoHandler>('echo', new EchoHandler())
  })
  .bind({ port: 9000 })
```

What's different:

- There's no `group` or `channel` call. Bun owns the event loop, and the socket type comes from the bootstrap you pick.
- `childHandler` takes a plain function in place of a `ChannelInitializer`.
- Codecs take an options object in place of positional arguments.
- Every handler gets a name, like Netty's `addLast(name, handler)` overload.
- `bind` returns a promise, which you await in place of calling `sync()`.

## Threads

There are no event loop groups because Bun runs your code on one thread. Handlers run there one event at a time, the way a Netty channel's handlers run on its event loop. Nothing inside one process needs to be thread safe (a `Map` shared by every handler is fine).

To use more cores, run several processes with [`Cluster`](/scaling/clustering) or several threads with [`WorkerGroup`](/scaling/workers).

## Async work

Handlers are synchronous, as in Netty. A handler can return a promise, but Netify doesn't wait for it. It only routes a rejection to `exceptionCaught`, and the next message on that connection goes straight through.

When later messages have to wait for a database call, do what you'd do with `setAutoRead(false)`: call `context.channel.pauseReads()` before the call and `resumeReads()` once it's done. There's a full example under [async work](/guide/handlers#async-work) in the handlers guide.

## Writes

`write`, `flush` and `writeAndFlush` behave as they do in Netty and return nothing. But flushes are batched. One made while the channel handles a read goes out when that read ends, and one made anywhere else goes out at the end of the event loop turn (in Netty you'd add `FlushConsolidationHandler` for that).

There's no `ChannelFuture` to listen on. `await channel.flushed()` settles once everything written so far is on the socket, and `await channel.writable()` waits until the channel drops below its low water mark. Failed writes go to `exceptionCaught`. If a channel gets more than `maxPendingBytes` queued (4 MiB by default) it fails with `QueueFullError` and closes. More on [writing](/guide/how-it-works#writing) and [backpressure](/guide/how-it-works#backpressure) in How it works.

## Buffers

Buffers are garbage collected, and there's no direct and heap split. Every `ByteBuf` wraps a `Uint8Array`.

You can ignore `retain` and `release` until you keep a decoded frame past `channelRead`. Decoders reuse frame objects, so read [Pooled frames](/guide/bytebuf#pooled-frames) before holding on to one.

## Closing

`close()` stops reading, sends what's queued and ends the socket. It returns a promise that settles once the channel is closed, like `closeFuture()`. `abort()` hangs up straight away.

Netty users often expect `handlerRemoved` on close. It isn't called, so put per-connection cleanup in `channelInactive`.

## Beyond Netty

A few things come with Netify that Netty leaves to you:

- [Reliable UDP](/transports/reliable) gives games ordered and unordered lanes over one socket.
- [`WebSocketBootstrap`](/transports/websocket) runs WebSocket on Bun's native server, with rooms through topics.
- [`ShardLink`](/scaling/sharding) links processes for a game world split across cores.
