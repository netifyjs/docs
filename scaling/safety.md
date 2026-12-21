---
title: Safety limits
description: 'Set frame sizes, buffered bytes, connection counts and timeouts before a Netify server goes public.'
---

# Safety limits

Every buffer Netify keeps for a client has a cap, but most defaults are generous for development. Before you go public, set the limits in this example to what your protocol needs.

```ts twoslash
import {
  ConsoleLogger,
  InboundHandlerAdapter,
  LengthFieldBasedFrameDecoder,
  ReadTimeoutHandler,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const logger = new ConsoleLogger()

/**
 * Hangs up on clients that cause errors
 * @class
 */
class GuardHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Logs the error and closes
   * @param context the connection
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

await new ServerBootstrap()
  .options({ maxConnections: 10_000, maxConnectionsPerAddress: 8 })
  .childOptions({
    maxPendingBytes: 1024 * 1024,
    highWaterMark: 64 * 1024,
    lowWaterMark: 32 * 1024,
  })
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<ReadTimeoutHandler>('timeout', new ReadTimeoutHandler(30_000))
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 4096,
          lengthFieldLength: 2,
          initialBytesToStrip: 2,
        }),
      )
      .addLast<GuardHandler>('guard', new GuardHandler())
  })
  .bind({ port: 7000 })
```

The frame limit matters most. `maxFrameLength` is the most the frame decoder collects for one message. Set it to your largest real message plus a margin. A bigger frame becomes a `DecoderError` with `Frame is too large`. Like any error from a `ByteToMessageDecoder`, it goes to `exceptionCaught` and closes the connection.

::: warning
Other errors don't close the connection, including those from a `MessageToMessageDecoder` or a `BinaryCodec`. Unhandled, they're logged as `Error was not handled` and the client stays connected. Add a handler like `GuardHandler` that decides what to close on.
:::

Past `maxConnections` or `maxConnectionsPerAddress`, new sockets are closed as they arrive. Both count per process, so a [cluster](/scaling/clustering) of 4 allows four times as many. Leave the per-address limit some headroom, since everyone behind one home or office router shares an address. Pass `admit` in `options` to reject blocked IPs before a channel is created.

`ReadTimeoutHandler` closes a connection that's been silent for 30 seconds. For protocols that keep talking, `IdleStateHandler` tells you the connection went quiet and lets you decide. [Spot dead connections](/recipes/heartbeats) sends a ping the first time and closes the second.

## Slow connections

A client can open a socket and then send nothing, or send its first bytes one at a time.

| Limit              | Where                                   | Default                        |
| ------------------ | --------------------------------------- | ------------------------------ |
| `firstReadTimeout` | `childOptions` on `ServerBootstrap`     | Off                            |
| `handshakeTimeout` | `options` on `ServerBootstrap`          | 10 seconds, TLS only           |
| `headerTimeout`    | `HttpServerCodec`, `HttpRequestDecoder` | 10 seconds on the server codec |
| `minBodyRate`      | `HttpServerCodec`, `HttpRequestDecoder` | 240 bytes a second             |

`firstReadTimeout` closes a connection that hasn't sent a byte in that many milliseconds. Turn it on for protocols where the client speaks first.

`headerTimeout` covers the first line and headers. After that, a body has to bring in `minBodyRate` bytes a second, checked once every `headerTimeout`. A slow upload that keeps moving is left alone.

## Slow readers

A client that stops reading lets your writes pile up in its queue.

| Limit                 | Default   | What happens                                                                                        |
| --------------------- | --------- | --------------------------------------------------------------------------------------------------- |
| `highWaterMark`       | 64 KiB    | `channel.isWritable` turns false and `channelWritabilityChanged` fires. Stopping is up to you       |
| `maxPendingBytes`     | 4 MiB     | A `QueueFullError` with `Write queue is full` goes to `exceptionCaught` and the channel closes      |
| `closeTimeout`        | 5 seconds | A close stops waiting for the queue to send and cuts the socket                                     |
| `maxBacklogBytes`     | 1 MiB     | Bytes arriving while reads are paused overflow, `Read backlog is full` fires and the channel closes |
| `pauseWhenUnwritable` | Off       | Reads stop while `isWritable` is false and start again once it drains                               |

Past the high water mark, stop sending, wait for the channel to [drain](/guide/how-it-works#backpressure), or drop the client. With `pauseWhenUnwritable` on, a client can't keep sending requests while it ignores the replies. In a game, a client that's stopped reading has usually lost its connection, and a cap of a few snapshots notices sooner.

## Rate limits

`ChannelTrafficShapingHandler` holds each connection to a number of bytes a second in each direction. Messages over the limit wait their turn in order, or are dropped if the connection closes first. On TCP the socket isn't read again until the connection is back under the limit. `GlobalTrafficShapingHandler` shares one limit across every connection it's added to, which keeps one busy shard from hogging the network link.

```ts twoslash
import {
  ChannelTrafficShapingHandler,
  GlobalTrafficShapingHandler,
  ServerBootstrap,
  type Channel,
} from '@netifyjs/netify'

const server = new GlobalTrafficShapingHandler({ writeLimit: 50_000_000 })

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<GlobalTrafficShapingHandler>('server', server)
      .addLast<ChannelTrafficShapingHandler>(
        'player',
        new ChannelTrafficShapingHandler({ readLimit: 16_000 }),
      )
  })
  .bind({ port: 7000 })
```

Create a `ChannelTrafficShapingHandler` per connection and share one `GlobalTrafficShapingHandler`. Put both at the front of the pipeline, where reads are raw bytes and writes are encoded.

- A single wait is capped at `maxDelay`, 15 seconds by default.
- Writes made with `channel.send` or `ChannelGroup.broadcast` skip the pipeline and aren't shaped.
- On UDP, one channel carries every peer. The limit covers the whole socket.

To limit messages as well as bytes, see the [Rate limits](/recipes/limits) recipe.

## Timeouts in seconds and milliseconds

The TCP `idleTimeout` in `childOptions` is in milliseconds, rounded up to whole seconds. On `WebSocketBootstrap`, `idleTimeout` is in seconds. The timeout handlers are under [Timeouts](/reference/options#timeouts) and [`IdleOptions`](/reference/options#idleoptions).

## HTTP and WebSocket

`HttpObjectAggregator` has no default limit, so pick one. A body over it gets a `413` and the rest is skipped. Keep it small in front of the JavaScript WebSocket protocol handler, since an upgrade request has almost no body. The decoder limits are under [`HttpDecoderOptions`](/reference/options#httpdecoderoptions).

On the native `WebSocketBootstrap`, lower `maxPayloadLength` from its 1 MiB default, and use the `upgrade` hook to turn clients away before they get a socket.

```ts twoslash
import {
  InboundHandlerAdapter,
  WebSocketBootstrap,
  WebSocketChannel,
  type HandlerContext,
  type UpgradeVerdict,
} from '@netifyjs/netify'

/**
 * Looks a session token up
 * @param token what the client sent
 */
const findUser = (token: string | null): string | null =>
  token === 'secret' ? 'alice' : null

/**
 * Greets the logged in user
 * @class
 */
class HelloHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Reads the user the hook attached
   * @param context the connection
   */
  public override channelActive(context: HandlerContext): void {
    if (context.channel instanceof WebSocketChannel) {
      console.log(`${String(context.channel.data)} joined`)
    }
  }
}

await new WebSocketBootstrap()
  .options({
    path: '/play',
    maxPayloadLength: 4096,
    maxConnections: 20_000,
    upgrade: (request: Request): UpgradeVerdict => {
      const token = new URL(request.url).searchParams.get('token')
      const user = findUser(token)

      return user === null
        ? { accept: false, status: 401 }
        : { accept: true, data: user }
    },
  })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<HelloHandler>('hello', new HelloHandler())
  })
  .bind({ port: 8080 })
```

The hook runs on the HTTP request before any channel exists. A refusal sends its `status`, or `403` without one. A hook that throws sends a `500`. Whatever you put in `data` shows up as `channel.data`. The other settings, including `backpressureLimit`, are under [`WebSocketBootstrapOptions`](/reference/options#websocketbootstrapoptions).

## Reliable UDP

UDP source addresses can be forged. Reliable UDP has two protections, both always on.

A new connect request gets a challenge back with a cookie tied to the sender's address. Only a client that returns the cookie becomes a peer, and the server stores nothing until then.

Connect packets are padded to 64 bytes and shorter ones are ignored, while the challenge is 29 bytes. Every reply is smaller than its request, so the server can't amplify an attack on someone else.

Set `maxPeers` to the number of players you expect. The default is 4096. `maxPeersPerAddress` stops one host taking them all, at 64 per IP or per `/64` for IPv6. With `encryption` on, have clients pin the server's key with `serverPublicKey`, or anyone in the middle can pose as the server (see [Encryption](/transports/reliable#encryption)). The remaining limits are under [`ReliableOptions`](/reference/options#reliableoptions).

## Behind a proxy

When a TCP server runs behind HAProxy, AWS NLB or another load balancer speaking PROXY protocol v1 or v2, put `ProxyProtocolHandler` first in the pipeline. It rejects untrusted peers, reads one PROXY header, stores the parsed `ProxyAddress` under `ProxyProtocolHandler.address` on `channel.attributes` and removes itself from the pipeline.

```ts twoslash
import {
  InboundHandlerAdapter,
  ProxyProtocolHandler,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
  type ProxyAddress,
} from '@netifyjs/netify'

/**
 * Reads the real client IP decoded from the PROXY header
 * @class
 */
class ClientIpHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Logs the client address once data arrives
   * @param context the connection
   * @param message first application bytes
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    const proxy = context.channel.attributes.get<ProxyAddress>(
      ProxyProtocolHandler.address,
    )
    console.log(proxy?.sourceAddress ?? context.channel.remoteAddress)
    context.fireChannelRead(message)
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<ProxyProtocolHandler>(
        'proxy',
        new ProxyProtocolHandler({
          trustedProxies: ['10.0.0.0/8', '127.0.0.1'],
        }),
      )
      .addLast<ClientIpHandler>('ip', new ClientIpHandler())
  })
  .bind({ port: 7000 })
```

Only connections from `trustedProxies` (IPv4 or IPv6 addresses and CIDR ranges) may send PROXY headers. Set `optional: true` to pass through direct connections that don't start with a PROXY signature. See [`ProxyProtocolOptions`](/reference/options#proxyprotocoloptions).

## Frame compression

Add `CompressionCodec` after your frame decoder and prepender to compress framed `ByteBuf` payloads with Zstd or Gzip. Each frame gets a 1-byte header flag (`0x00` raw, `0x01` compressed), so payloads under `minBytes` skip compression with almost no overhead.

```ts twoslash
import {
  CompressionCodec,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  ServerBootstrap,
  type Channel,
} from '@netifyjs/netify'

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 1024 * 1024,
          lengthFieldLength: 4,
          initialBytesToStrip: 4,
        }),
      )
      .addLast<LengthFieldPrepender>(
        'prepender',
        new LengthFieldPrepender({ lengthFieldLength: 4 }),
      )
      .addLast<CompressionCodec>(
        'compress',
        new CompressionCodec({
          algorithm: 'zstd',
          minBytes: 256,
          maxDecompressedBytes: 4 * 1024 * 1024,
          maxCompressionRatio: 100,
        }),
      )
  })
  .bind({ port: 7000 })
```

`maxDecompressedBytes` and `maxCompressionRatio` guard against decompression bombs. For Zstd frames with a declared content size, both caps are checked before decompressing. See [`CompressionOptions`](/reference/options#compressionoptions).

## Overload shedding

`EventLoopMonitor` tracks event-loop lag and optional heap pressure with hysteresis so brief spikes don't flap the server in and out of overload. Plug `monitor.admit` into `ServerBootstrap` or `WebSocketBootstrap` to turn away new connections under load, and add a shared `OverloadHandler` to drop or close non-exempt traffic.

```ts twoslash
import {
  EventLoopMonitor,
  OverloadHandler,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const monitor = EventLoopMonitor.start({
  interval: 50,
  maxLagMs: 100,
  recoverLagMs: 40,
  maxHeapBytes: 512 * 1024 * 1024,
})

const shedder = new OverloadHandler({
  monitor,
  action: 'drop',
  exempt: (_context: HandlerContext, message: unknown): boolean =>
    message === 'ping',
})

await new ServerBootstrap()
  .options({ admit: monitor.admit })
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<OverloadHandler>('overload', shedder)
  })
  .bind({ port: 7000 })
```

Read `monitor.isOverloaded` in readiness probes and call `monitor.stop()` on shutdown.

## Slow consumers

Pass `slowConsumer` to `ChannelGroup`, `Gateway`, `PacketGroup` or `PacketRooms` to stop lagging receivers from filling their send queues during broadcasts.

```ts twoslash
import { ChannelGroup, type Channel } from '@netifyjs/netify'

const room = new ChannelGroup({
  slowConsumer: {
    policy: 'drop',
    maxDrops: 5,
    onSlow: (
      channel: Channel,
      action: 'drop' | 'close',
      drops: number,
    ): void => {
      console.log(channel.id, action, drops)
    },
  },
})
```

`'drop'` skips broadcasts to an unwritable channel and resets its streak once it drains again, closing the channel if consecutive drops reach `maxDrops`. `'close'` removes and closes an unwritable channel straight away. `'queue'` is the default.

## Checking what clients send

None of these limits catch a well-formed frame full of nonsense. Check every field, like positions and speeds, before it touches your state. The handler on [Game servers](/scaling/games) clamps movement this way.

## Next

- [Rate limits](/recipes/limits)
- [Deploying](/production/deploying)
- [Troubleshooting](/help/troubleshooting)
