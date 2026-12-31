---
title: WebSocket server in Bun
description: "Run a WebSocket server on Bun's native WebSocket with Netify handlers, rooms through topics, and an upgrade hook that checks clients first."
---

# WebSocket

Browsers can't open TCP or UDP sockets, but they all speak WebSocket. It's a two-way, ordered connection like [TCP](/transports/tcp), and native clients can use it too.

There are two ways to run it:

|                            | `WebSocketBootstrap`                                   | The WebSocket codec                              |
| -------------------------- | ------------------------------------------------------ | ------------------------------------------------ |
| Runs on                    | `Bun.serve`, with Bun doing the protocol work natively | A normal TCP pipeline, in JavaScript, like Netty |
| Room broadcasts            | Bun sends them natively                                | Your code sends to each channel                  |
| Server or client           | Server only                                            | Both                                             |
| Handlers below the framing | No                                                     | Yes                                              |

`WebSocketBootstrap` is the default. Use the codec for a client, a handler that sees raw frames, or a port shared with an HTTP pipeline.

## The native server

```ts twoslash
import {
  InboundHandlerAdapter,
  TextWebSocketFrame,
  WebSocketBootstrap,
  type HandlerContext,
  type WebSocketChannel,
} from '@netifyjs/netify'

/**
 * Sends text back with a prefix
 * @class
 */
class EchoHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Echoes text frames
   * @param context where the echo goes
   * @param message a frame from the client
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof TextWebSocketFrame)) return

    context.writeAndFlush(`echo: ${message.text()}`)
  }
}

const server = await new WebSocketBootstrap()
  .options({ path: '/play', maxPayloadLength: 64 * 1024 })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<EchoHandler>('echo', new EchoHandler())
  })
  .bind({ port: 8080 })

console.log(`ws://localhost:${String(server.port)}/play`)
```

Bun handles the upgrade, framing and pings. Each message arrives whole, as a `TextWebSocketFrame` or a `BinaryWebSocketFrame`. Send text as a string or text frame, and binary as a `Uint8Array`, a `ByteBuf` or a binary frame.

Lower `maxPayloadLength` from its 1 MiB default to your largest message. The rest is in [`WebSocketBootstrapOptions`](/reference/options#websocketbootstrapoptions).

::: warning
A channel reuses one `BinaryWebSocketFrame` for all binary messages. To keep one past `channelRead`, call `retain()` on its `content`, or turn reuse off with `pooled: false`. See [pooled frames](/guide/bytebuf#pooled-frames).
:::

### Checking a client before it gets in

The `upgrade` hook sees the HTTP request before Bun creates the socket. A client you refuse never gets a channel.

```ts twoslash
import {
  InboundHandlerAdapter,
  WebSocketBootstrap,
  WebSocketChannel,
  WebSocketHandshakeComplete,
  type HandlerContext,
  type UpgradeVerdict,
} from '@netifyjs/netify'

/**
 * A signed in player
 */
type Player = {
  /**
   * The player's name
   */
  readonly name: string
}

/**
 * Greets the player by name
 * @class
 */
class GreetHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Says hello once the socket is up
   * @param context the player's context
   * @param event a user event
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (!(event instanceof WebSocketHandshakeComplete)) return
    if (!(context.channel instanceof WebSocketChannel)) return

    const player = context.channel.data as Player
    context.writeAndFlush(`hello ${player.name}`)
  }
}

/**
 * Lets in requests with a known token
 * @param request the upgrade request
 */
const authenticate = (request: Request): UpgradeVerdict => {
  const token = new URL(request.url).searchParams.get('token')
  if (token !== 'secret') return { accept: false, status: 401 }

  return { accept: true, data: { name: 'ellie' } }
}

await new WebSocketBootstrap()
  .options({ path: '/play', upgrade: authenticate })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<GreetHandler>('greet', new GreetHandler())
  })
  .bind({ port: 8080 })
```

The `data` you return ends up on `channel.data`. The hook can be async. A throw gives the client a 500, and a refusal without a `status` gives a 403. On a public server, set `maxConnections` and `maxConnectionsPerAddress` too. Requests over them get a 503 or a 429 before the hook runs.

`WebSocketHandshakeComplete` fires once the socket is open and your setup has run. It carries the `uri`, request `headers` and agreed `subprotocol`. The codec fires it too.

### Rooms

Rooms are Bun's pub/sub topics. A channel joins with `subscribe`, and one `publish` reaches every subscriber.

```ts twoslash
import {
  InboundHandlerAdapter,
  TextWebSocketFrame,
  WebSocketBootstrap,
  WebSocketChannel,
  WebSocketHandshakeComplete,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Puts each player in the lobby and relays chat
 * @class
 */
class LobbyHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Joins the lobby once the socket is up
   * @param context the player's context
   * @param event a user event
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (!(event instanceof WebSocketHandshakeComplete)) return
    if (context.channel instanceof WebSocketChannel) {
      context.channel.subscribe('lobby')
    }
  }

  /**
   * Relays chat to the rest of the lobby
   * @param context the player's context
   * @param message a frame
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof TextWebSocketFrame)) return
    if (context.channel instanceof WebSocketChannel) {
      context.channel.publish('lobby', message.text())
    }
  }
}

const server = await new WebSocketBootstrap()
  .options({ path: '/play' })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<LobbyHandler>('lobby', new LobbyHandler())
  })
  .bind({ port: 8080 })

setInterval((): void => {
  server.publish('lobby', `${String(server.subscriberCount('lobby'))} online`)
}, 5000)
```

`channel.publish` skips the sender and `server.publish` reaches everyone. Publishes skip the pipeline, so send a string or bytes you've already encoded. A closed channel leaves its topics.

With `flushDelay` set, publishes wait too. Everything a client gets in that time goes out together, still as separate messages and in order.

```ts
new WebSocketBootstrap().childOptions({ flushDelay: 50 })
```

With 4000 clients in rooms of 50, each publishing once a second, that cut the server's CPU use by about 75%. Messages arrive up to 50 ms later.

### Sending outside a message

Flushes during a client's read go to Bun when the read ends. Flushes from anywhere else, like a game tick, go out together at the end of the event loop turn. Eight updates to one client in a tick cost one system call.

A `Uint8Array` you write isn't copied, so leave it alone. Pooled buffers are copied if they're still waiting when the read ends. A client gets your writes and publishes in the order you made them.

### Slow clients

Once Bun's socket buffer passes `backpressureLimit` (16 MiB), Netify holds further sends in order and hands them over as it drains. That's [backpressure](/guide/how-it-works#backpressure). `channel.isWritable` turns false and `channelWritabilityChanged` fires, as on [TCP](/transports/tcp). You can wait with `await channel.writable()`.

Publishes to a slow client join the same queue. Its topics come off Bun's fan-out until it catches up.

| Option                     | Default | What happens                                       |
| -------------------------- | ------- | -------------------------------------------------- |
| `maxPendingBytes`          | 4 MiB   | The channel fails with `QueueFullError` and closes |
| `closeOnBackpressureLimit` | `false` | Slow clients close once Bun's buffer fills         |

`maxPendingBytes` goes in `childOptions`. A single message bigger than that is refused too, so raise it if you send large ones. A channel that fails this way closes with code 1011.

### More than one core

Pass `threads: 4` to `options` to hold the connections on four other threads. Your handlers stay on the thread that called `bind`. See [Connection threads](/scaling/workers#connection-threads).

### Closing

`channel.close()` stops reading, sends what's queued and closes with code 1000. After `closeTimeout` (5 seconds, in `childOptions`) the socket is cut. `server.close()` closes every channel this way.

`server.shutdownGracefully(timeout)` first fires a `ShutdownEvent` on each channel and waits up to the timeout. `server.drain({ timeout, signal })` also accepts an `AbortSignal`. See [Shut down cleanly](/recipes/shutdown) and [closing](/guide/how-it-works#closing).

### Rotating TLS certificates

When `WebSocketBootstrap` runs with `tls`, call `await server.reloadTls(nextTls)` to rotate certificates for new connections while open sockets keep running. Topic publishes continue reaching sockets on both the new and draining servers.

### What Bun handles for you

Differences from Netty:

- The pipeline starts at whole messages. You'll never see a `ContinuationWebSocketFrame`.
- Bun answers pings. `controlFrames: true` only lets you see them.
- `pauseReads()` holds the client back in Bun until you resume.
- `remotePort` is always 0.

Prefer writing strings to `TextWebSocketFrame`s. A frame holds bytes, which Bun's `sendText` has to decode.

For a client, use the `WebSocket` built into Bun and Node.js, or the codec below.

## The WebSocket codec

The codec runs on a `ServerBootstrap`. The pipeline starts with HTTP. On an upgrade request, the protocol handler does the handshake and swaps the HTTP handlers for frame codecs.

```ts twoslash
import {
  HttpObjectAggregator,
  HttpServerCodec,
  InboundHandlerAdapter,
  ServerBootstrap,
  TextWebSocketFrame,
  WebSocketServerProtocolHandler,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Bounces text frames back
 * @class
 */
class EchoHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Echoes text frames
   * @param context where the echo goes
   * @param message a frame from the client
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof TextWebSocketFrame)) return

    context.writeAndFlush(new TextWebSocketFrame(`echo: ${message.text()}`))
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<HttpServerCodec>('codec', new HttpServerCodec())
      .addLast<HttpObjectAggregator>(
        'aggregator',
        new HttpObjectAggregator(64 * 1024),
      )
      .addLast<WebSocketServerProtocolHandler>(
        'websocket',
        new WebSocketServerProtocolHandler({
          path: '/echo',
          subprotocols: ['game.v1'],
          maxFramePayloadLength: 64 * 1024,
          maxMessagePayloadLength: 256 * 1024,
          allowedOrigins: ['https://app.example'],
          autoPong: true,
        }),
      )
      .addLast<EchoHandler>('echo', new EchoHandler())
  })
  .bind({ port: 8080 })
```

Other paths carry on as plain HTTP. After the upgrade, the protocol handler answers pings and close frames. Set `autoPong: false` to receive `PingWebSocketFrame` in your own handler instead of replying automatically. Pass `allowedOrigins` as a list or predicate to reject mismatched `Origin` headers with a `403`.

| Close code | Cause                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------- |
| 1007       | Text isn't valid UTF-8                                                                          |
| 1009       | A frame exceeds `maxFramePayloadLength` or fragmented message exceeds `maxMessagePayloadLength` |

`maxMessagePayloadLength` defaults to 16 times `maxFramePayloadLength` and caps cumulative bytes across fragmented messages. The codec doesn't join fragmented messages. The first frame has `finalFragment` false, and `ContinuationWebSocketFrame`s follow until one has it true.

### Decoding without a copy

The decoder unmasks frames in place and hands out slices of the read buffer. A kept frame holds its whole read in memory, and its content can't grow. Copy the bytes out to keep or append to them.

Set `inPlace: false` on `WebSocketServerProtocolHandler`, `WebSocketClientProtocolHandler` or `WebSocketFrameDecoder` to get a copy of each frame instead.

### A client

`WebSocketClientProtocolHandler` sends the upgrade request as soon as the TCP channel is active.

```ts twoslash
import {
  Bootstrap,
  HttpClientCodec,
  HttpObjectAggregator,
  InboundHandlerAdapter,
  TextWebSocketFrame,
  WebSocketClientProtocolHandler,
  WebSocketHandshakeComplete,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Says hello once the upgrade is done
 * @class
 */
class HelloHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Sends the greeting after the handshake
   * @param context where the greeting goes
   * @param event the user event
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (!(event instanceof WebSocketHandshakeComplete)) {
      context.fireUserEventTriggered(event)
      return
    }

    context.writeAndFlush(new TextWebSocketFrame('hello'))
  }

  /**
   * Prints what comes back
   * @param context unused
   * @param message a frame from the server
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (message instanceof TextWebSocketFrame) console.log(message.text())
  }
}

await new Bootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline
      .addLast<HttpClientCodec>('codec', new HttpClientCodec())
      .addLast<HttpObjectAggregator>(
        'aggregator',
        new HttpObjectAggregator(64 * 1024),
      )
      .addLast<WebSocketClientProtocolHandler>(
        'websocket',
        new WebSocketClientProtocolHandler('ws://127.0.0.1:8080/echo'),
      )
      .addLast<HelloHandler>('hello', new HelloHandler())
  })
  .connect({ hostname: '127.0.0.1', port: 8080 })
```

::: warning
The URL only builds the upgrade request. Connect to the right address yourself and set `tls` for `wss`. Don't send before `WebSocketHandshakeComplete`, since the frame codecs aren't there yet.
:::

For auth headers or subprotocols, pass an options object instead of the URL. See the [API reference](/reference/api#websocket-codecs) and [`WebSocketClientOptions`](/reference/options#websocketclientoptions).

## Next

- [A browser client](/tutorial/browser) to connect from a web page
- [Rooms and broadcasts](/recipes/rooms)
