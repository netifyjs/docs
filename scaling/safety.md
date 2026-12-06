---
title: Safety limits
description: 'Set frame sizes, buffered bytes, connection counts and timeouts before a Netify server goes public.'
---

# Safety limits

Once your server is on the internet, anyone can connect to it and send it anything. Every buffer Netify keeps for a client has a cap, but most of the defaults are generous so they don't get in your way while you develop. If your biggest message is 200 bytes, there's no reason to accept a 16 MiB one. Before you go public, set the limits in this example to what your protocol actually needs.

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

Of all these, the frame limit matters most. The frame decoder collects bytes until it has a whole message (a frame), and `maxFrameLength` is the most it'll collect. Set it to the largest message your protocol can legitimately send, plus a bit of margin. A frame over the limit becomes a `DecoderError` with the message `Frame is too large`. Like any error from a framing decoder (a `ByteToMessageDecoder`), it goes to `exceptionCaught` and then closes the connection.

::: warning
Other errors don't close the connection, including those from a `MessageToMessageDecoder` or a `BinaryCodec`. If nothing handles one, the end of the pipeline logs `Error was not handled` and the client stays connected. Add a handler like `GuardHandler` that decides what to close on.
:::

Once `maxConnections` or `maxConnectionsPerAddress` is reached, new sockets are closed as they arrive. Both limits count per process, so a [cluster](/scaling/clustering) of 4 allows four times as many. Leave the per-address limit some headroom, because everyone behind the same home or office router shares one address. With a limit of 1, one person in an office would lock out everyone else there.

`ReadTimeoutHandler` closes a connection that's been silent for 30 seconds. If your protocol is meant to keep talking, use `IdleStateHandler` instead, which tells you the connection went quiet and lets you decide what to do. A common approach, used in [Spot dead connections](/recipes/heartbeats), is to send a ping the first time and close the connection the second time.

## Slow readers

A client can stop reading while you keep sending to it, and everything you send piles up in its write queue. Two limits deal with that:

- Crossing `highWaterMark` only flips `channel.isWritable` to false and fires `channelWritabilityChanged`. It's then up to your handler to stop sending, wait for the channel to [drain](/guide/how-it-works#backpressure), or drop the client.
- `maxPendingBytes` is the hard cap. A write past it fires a `QueueFullError` with the message `Write queue is full` into `exceptionCaught`, and the channel closes.

The default hard cap is 4 MiB per channel. In a game, a client that's stopped reading has usually lost its connection, and a cap of a few snapshots notices that much sooner.

Closing has the same problem. A close sends what's queued before it ends the socket, and a client that never reads would hold that up forever. `closeTimeout` caps the wait at 5 seconds by default, then cuts the socket.

Reads have a cap too. While reads are paused, anything that still arrives waits in a backlog of up to `maxBacklogBytes`, which is 1 MiB by default. Past that, the channel fires `Read backlog is full` into `exceptionCaught` and hangs up.

## Rate limits

A player who sends far more than a real client would is either buggy or up to something. `ChannelTrafficShapingHandler` holds each connection to a set number of bytes a second in each direction. Messages over the limit wait their turn and go out in order, or get dropped if the connection closes first, and on TCP the socket isn't read again until the connection is back under the limit. `GlobalTrafficShapingHandler` works the same way with one limit shared by every connection it's added to. It keeps one busy shard from taking more than its share of the network link.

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

Create a new `ChannelTrafficShapingHandler` for each connection and share one `GlobalTrafficShapingHandler` across all of them. Put both at the front of the pipeline, where reads are still raw bytes and writes are already encoded. A few more details:

- A single wait is capped at `maxDelay`, 15 seconds by default.
- Writes made with `channel.send` or `ChannelGroup.broadcast` aren't shaped, because they skip the pipeline.
- On UDP, one channel carries every peer. The limit covers the whole socket.

To limit messages as well as bytes, see the [Rate limits](/recipes/limits) recipe.

## Timeouts in seconds and milliseconds

The TCP `idleTimeout` in `childOptions` is in milliseconds and gets rounded up to whole seconds. On `WebSocketBootstrap`, `idleTimeout` is in seconds, because it goes straight to Bun. The timeout handlers are listed under [Timeouts](/reference/options#timeouts) and [`IdleOptions`](/reference/options#idleoptions).

## HTTP and WebSocket

`HttpObjectAggregator` has no default limit, so you have to pick one. A body over it gets a `413` and the rest is skipped. In front of the JavaScript WebSocket protocol handler, keep the limit small, because an upgrade request has almost no body. The decoder limits are under [`HttpDecoderOptions`](/reference/options#httpdecoderoptions).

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

The hook runs on the HTTP request before any channel exists. A refusal sends its `status` as the response, or `403` if it doesn't have one, and a hook that throws sends a `500`. Whatever you put in `data` shows up as `channel.data`. The other settings, including `backpressureLimit`, are under [`WebSocketBootstrapOptions`](/reference/options#websocketbootstrapoptions).

## Reliable UDP

Anyone can send a UDP packet that claims to come from any address. Reliable UDP has two protections against forged packets, and both are always on.

First, a new connect request gets a challenge back, holding a cookie tied to the sender's address. Only a client that returns the cookie becomes a peer. The server stores nothing until then, and a flood of forged connects costs it one small reply each.

Second, connect packets are padded to 64 bytes and shorter ones are ignored, while the challenge is only 29 bytes. Since every reply is smaller than the request, an attacker can't use the server to multiply traffic aimed at someone else.

Set `maxPeers` to the number of players you expect. The default is 4096. With `encryption` on, have clients pin the server's key with `serverPublicKey`. Without it, anyone in the middle can pose as the server (see [Encryption](/transports/reliable#encryption)). The remaining limits are under [`ReliableOptions`](/reference/options#reliableoptions).

## Checking what clients send

None of these limits will catch a well-formed frame full of nonsense. Check every field before it touches your state. Positions should be inside the map, speeds under the limit, and numbers finite. The handler on [Game servers](/scaling/games) clamps movement in this way.

## Next

- [Rate limits](/recipes/limits)
- [Deploying](/production/deploying)
- [Troubleshooting](/help/troubleshooting)
