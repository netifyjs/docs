---
title: WebSocket server in Bun
description: "Run a WebSocket server on Bun's native WebSocket with Netify handlers, rooms through topics, and an upgrade hook that checks clients first."
---

# WebSocket

Pick WebSocket when your players connect from a browser. Browsers can't open raw TCP or UDP sockets, but every one of them speaks WebSocket, and it gives you the same kind of two-way, ordered connection as [TCP](/transports/tcp). Native clients can use it too, and then one server covers both.

Netify gives you two ways to run it:

|                            | `WebSocketBootstrap`                                   | The WebSocket codec                              |
| -------------------------- | ------------------------------------------------------ | ------------------------------------------------ |
| Runs on                    | `Bun.serve`, with Bun doing the protocol work natively | A normal TCP pipeline, in JavaScript, like Netty |
| Room broadcasts            | About 20 times faster, because Bun sends them itself   | Your code sends to each channel                  |
| Server or client           | Server only                                            | Both                                             |
| Handlers below the framing | No                                                     | Yes                                              |

For a plain echo the two are about as fast as each other, but once you have rooms Bun's broadcasts make a big difference, and `WebSocketBootstrap` is the better default. The codec fits when you need a WebSocket client, a handler that sees the raw frames, or one port shared with an existing HTTP pipeline.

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

By the time a message reaches your handlers, Bun has already dealt with the HTTP upgrade, the framing and the pings. Each message arrives whole, as a `TextWebSocketFrame` or a `BinaryWebSocketFrame`. To send text, write a string or a text frame. To send binary, write a `Uint8Array`, a `ByteBuf` or a binary frame.

Set `path`, and lower `maxPayloadLength` from its 1 MiB default to the size of your largest message. The other settings are listed in [`WebSocketBootstrapOptions`](/reference/options#websocketbootstrapoptions).

::: warning
A channel reuses one `BinaryWebSocketFrame` for all its binary messages. Once `channelRead` returns, the next message arrives in that same object with new content. To keep a message, call `retain()` on its `content` and the channel will switch to a fresh frame. You can also turn reuse off with `pooled: false` (see [pooled frames](/guide/bytebuf#pooled-frames)).
:::

### Checking a client before it gets in

You'll usually want to know who a player is before they connect. The `upgrade` hook sees the HTTP request before Bun creates the socket, and a client you turn away here never gets a channel or reaches your pipeline.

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

  return { accept: true, data: { name: 'alice' } }
}

await new WebSocketBootstrap()
  .options({ path: '/play', upgrade: authenticate })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<GreetHandler>('greet', new GreetHandler())
  })
  .bind({ port: 8080 })
```

Whatever you return as `data` ends up on `channel.data`, where your handlers can read it. The hook can be async. If it throws, the client gets a 500, and a refusal without a `status` gets a 403. On a public server, set `maxConnections` and `maxConnectionsPerAddress` too. Requests over those limits get a 503 or a 429 before the hook even runs.

`WebSocketHandshakeComplete` fires once the socket is open and your setup has run. It carries the `uri`, the request `headers` and the agreed `subprotocol`. The codec fires the same event, and a handler that waits for it works on both kinds of server.

### Rooms

Rooms are built on Bun's pub/sub topics. A channel joins a room with `subscribe`, and a single `publish` reaches everyone subscribed, with Bun doing the sending natively.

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

`channel.publish` reaches everyone in the room except the sender, while `server.publish` reaches everyone. Published messages skip the pipeline on both sides. Your encoders won't run on them, so publish a string or bytes you've already encoded. A channel that closes leaves its topics automatically.

### Sending outside a message

Writes you flush while handling a client's message go to Bun when that read ends. Writes you flush at any other time, like from a game tick, are collected and sent together at the end of that turn of the event loop. If you send eight updates to one client in a tick, they cost a single system call. On the fan-out benchmark, this took writes to each client from about 150,000 to about 700,000 deliveries a second.

Bun gets a `Uint8Array` you write as it is, without a copy. Leave it alone once it's written. Pooled buffers are copied if they're still waiting when the read ends. A publish sends anything you've already flushed first, and a client always gets your writes and publishes in the order you made them.

### Slow clients

A client on a bad connection may read more slowly than you send. When that happens, Bun's buffer for the socket grows, and once it passes `backpressureLimit` (16 MiB by default) Netify starts holding further sends in the channel, in order, handing them to Bun as the socket drains. Holding back like this is called [backpressure](/guide/how-it-works#backpressure). While it's happening `channel.isWritable` is false and `channelWritabilityChanged` fires, the same as on [TCP](/transports/tcp), and a handler can wait with `await channel.writable()`.

Publishes to a slow client join the same queue, behind the writes already waiting. Its topics come off Bun's native fan-out until it catches up, then go back on.

Everything waiting counts towards `maxPendingBytes` in `childOptions`, which is 4 MiB by default. A send that goes past it fails the channel with `QueueFullError` and closes it. If you'd rather drop slow clients as soon as Bun's buffer fills, set `closeOnBackpressureLimit`.

### Closing

`channel.close()` stops reading, sends what's queued, then closes with code 1000. If the client won't take the rest within `closeTimeout` (5 seconds by default, in `childOptions`), its socket is cut. `server.close()` closes every channel this way. `server.shutdownGracefully(timeout)` first fires a `ShutdownEvent` on each channel and gives them until the timeout to finish, which [Shut down cleanly](/recipes/shutdown) builds on. The full close sequence is under [closing](/guide/how-it-works#closing).

### What Bun handles for you

Because Bun owns the socket, a few things work differently from Netty:

- The pipeline starts at whole messages. Nothing sits below the framing, and you'll never see a `ContinuationWebSocketFrame`.
- Bun answers pings itself. `controlFrames: true` only lets you see them.
- `pauseReads()` pauses the socket in Bun, and the client is held back until you resume.
- `remotePort` is always 0 because Bun doesn't expose it.

Write strings rather than `TextWebSocketFrame`s where you can. Bun's `sendText` takes a string and a frame holds bytes, which costs a decode.

`WebSocketBootstrap` only runs servers. For a client, use Bun's built-in `WebSocket` or the codec below.

## The WebSocket codec

The codec runs on an ordinary `ServerBootstrap`. Each connection's pipeline starts out speaking HTTP. When an upgrade request comes in, the protocol handler does the WebSocket handshake and swaps the HTTP handlers for frame codecs (the handlers that turn bytes into frames and back).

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
        }),
      )
      .addLast<EchoHandler>('echo', new EchoHandler())
  })
  .bind({ port: 8080 })
```

Requests for other paths carry on down the pipeline as plain HTTP, and one port can serve both. After the upgrade, the protocol handler answers pings and close frames and closes the connection with code 1007 if text isn't valid UTF-8. Your handlers get text, binary and continuation frames, and any frame bigger than `maxFramePayloadLength` closes the connection with code 1009.

A client is allowed to split one message across several frames, and the codec doesn't join them back up. When that happens, the first frame has `finalFragment` set to false, and `ContinuationWebSocketFrame`s follow until one has it set to true.

### Decoding without a copy

By default the decoder copies each frame out of the read buffer. Set `inPlace: true` on `WebSocketServerProtocolHandler`, `WebSocketClientProtocolHandler` or `WebSocketFrameDecoder` and it unmasks the data where it is and hands out slices of the read buffer instead. Frames decode the same either way, and it's about 15% faster per frame at 64 bytes and 35 to 45% faster from 1 KiB up.

With `inPlace` on, a frame you keep holds its whole read in memory, and its content can't grow. If you hold on to frames for long, or want to append to them, copy the bytes out.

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
The URL only builds the upgrade request. It doesn't choose the host or turn on TLS, so connect the bootstrap to the right address yourself and set `tls` for a `wss` server. You also can't send anything before `WebSocketHandshakeComplete`, because the frame codecs only join the pipeline at that point.
:::

For auth headers or subprotocols, pass an options object in place of the URL. The protocol handlers and frame classes are in the [API reference](/reference/api#websocket-codecs), and their options are under [`WebSocketClientOptions`](/reference/options#websocketclientoptions).

## Next

- [A browser client](/tutorial/browser) to connect from a web page
- [Rooms and broadcasts](/recipes/rooms)
