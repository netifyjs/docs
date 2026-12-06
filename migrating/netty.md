---
title: Migrating from Netty to Bun
description: 'Netify brings Netty channels, pipelines, handlers and codecs to Bun and TypeScript. The class names, what changed and how to port a handler.'
---

# From Netty

Netify keeps Netty's model. A connection is a channel, the channel has a pipeline, and handlers in the pipeline see every read, write and state change. If you've written a Netty server, you already know how a Netify one fits together.

## Names

Most class names carry over. Here's what changed:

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

A Netty echo server:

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

The same server in Netify:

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

Worth noticing:

- There's no `group` or `channel` call. Bun owns the event loop and the socket type comes from the bootstrap.
- `childHandler` takes a plain function in place of a `ChannelInitializer`.
- Codecs take an options object in place of positional arguments.
- Every handler gets a name, like Netty's `addLast(name, handler)` overload.
- `bind` returns a promise, so there's no `sync()`.

## Threads

Bun runs your code on one thread, which is why event loop groups are gone. Handlers run on it one event at a time, the way a Netty channel's handlers run on its event loop. For more cores, use [`Cluster`](/scaling/clustering) for processes or [`WorkerGroup`](/scaling/workers) for threads.

Nothing needs to be thread safe inside one process. A `Map` shared by every handler is fine.

## Async work

Handlers are synchronous, as in Netty. A handler that returns a promise gets its rejection sent to `exceptionCaught`, and nothing else waits for it. The next message on that connection goes straight on.

If later messages have to wait for a database call, do what you'd do with `setAutoRead(false)`. Call `context.channel.pauseReads()` before the call and `resumeReads()` once it's done. [Handlers](/guide/handlers#async-work) shows the pattern.

## Writes

`write`, `flush` and `writeAndFlush` work as in Netty and return nothing. A flush made while the channel handles a read goes out when that read ends. One made anywhere else goes out at the end of the event loop turn. Netty users would reach for `FlushConsolidationHandler` to get that.

There's no `ChannelFuture` to listen on. `await channel.flushed()` settles once everything written so far is on the socket, and `await channel.writable()` waits for the channel to drop below its low water mark. A write that fails goes to `exceptionCaught`. A channel with more than `maxPendingBytes` queued (4 MiB by default) fails with `QueueFullError` and closes. See [Writing](/guide/how-it-works#writing) and [Backpressure](/guide/how-it-works#backpressure).

## Buffers

Buffers are garbage collected. Ignore `retain` and `release` until you keep a decoded frame past `channelRead`, because decoders reuse frame objects. [Pooled frames](/guide/bytebuf#pooled-frames) shows how to keep one safely.

There's no direct and heap split. Every `ByteBuf` wraps a `Uint8Array`.

## Closing

`close()` returns a promise that settles once the channel is closed, like `closeFuture()`. It stops reading, sends what's queued, then ends the socket. `abort()` hangs up without waiting.

One thing catches Netty users out: closing a channel doesn't call `handlerRemoved`. Put per connection cleanup in `channelInactive`.

## What else is there

Netify adds a few things Netty leaves to you. [Reliable UDP](/transports/reliable) gives games ordered and unordered lanes over one socket. [`WebSocketBootstrap`](/transports/websocket) runs WebSocket on Bun's native server, with rooms through topics. [`ShardLink`](/scaling/sharding) links processes for a game world split across cores.
