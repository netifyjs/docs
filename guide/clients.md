---
title: TCP, UDP and WebSocket clients in Bun
description: 'Connect to servers from Bun with Netify. TCP clients with framing and replies, reconnecting, TLS, UDP, reliable UDP, WebSocket and HTTP.'
---

# Clients

Every transport with a server also has a client, built on the same pipeline, so the codecs and handlers from your server work on a client as well.

| Transport    | Client                                         |
| ------------ | ---------------------------------------------- |
| TCP and Unix | `Bootstrap`                                    |
| UDP          | `DatagramBootstrap` with `connect`             |
| Reliable UDP | `ReliableBootstrap` with `connect`             |
| WebSocket    | Bun's `WebSocket`, or the codec on `Bootstrap` |
| HTTP         | `HttpClientCodec` on `Bootstrap`               |

## TCP

For TCP you use `Bootstrap`. Pass your setup function to `handler` and call `connect`.

```ts twoslash
import {
  Bootstrap,
  ByteBuf,
  InboundHandlerAdapter,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Says hello and prints the answer
 * @class
 */
class HelloHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Greets the server once connected
   * @param context the connection
   */
  public override channelActive(context: HandlerContext): void {
    context.writeAndFlush(ByteBuf.fromString('hello'))
  }

  /**
   * Prints whatever comes back
   * @param context the connection
   * @param message bytes from the server
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (message instanceof ByteBuf) console.log(message.toString())
  }
}

const channel = await new Bootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline.addLast<HelloHandler>('hello', new HelloHandler())
  })
  .connect({ hostname: '127.0.0.1', port: 9000 })
```

`connect` resolves once the connection is up and your setup has run. If nothing is listening it rejects with `Connection failed`, with the socket error in `cause`.

Write from a handler or from the channel `connect` gave you. `channel.writeAndFlush('hi')` goes through the whole pipeline, encoders included, and returns straight away. If you need to know when the bytes are on the socket, `await channel.flushed()`.

## Waiting for a reply

Most clients send something and then wait for the answer. One way is to keep a promise per question in the handler and settle them as replies come in. This client speaks lines of text and the server answers each line in order.

```ts twoslash
import {
  Bootstrap,
  LineBasedFrameDecoder,
  SimpleInboundHandler,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Matches each reply to the question before it
 * @class
 */
class AskHandler extends SimpleInboundHandler<string> {
  /**
   * Questions still waiting, oldest first
   */
  private readonly waiting: PromiseWithResolvers<string>[]

  /**
   * Starts with nothing pending
   */
  public constructor() {
    super()

    this.waiting = []
  }

  /**
   * Sends a line and waits for the answer
   * @param channel where to ask
   * @param question one line of text
   */
  public ask(channel: Channel, question: string): Promise<string> {
    const answer = Promise.withResolvers<string>()
    this.waiting.push(answer)

    channel.writeAndFlush(`${question}\n`)
    return answer.promise
  }

  /**
   * Takes strings
   * @param message whatever the decoder passed on
   */
  protected override accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  /**
   * Hands the line to the oldest question
   * @param context the connection
   * @param line the answer
   */
  protected override messageReceived(
    context: HandlerContext,
    line: string,
  ): void {
    this.waiting.shift()?.resolve(line)
  }

  /**
   * Fails anything still waiting
   * @param context the connection
   */
  public override channelInactive(context: HandlerContext): void {
    for (const answer of this.waiting) {
      answer.reject(new Error('Connection closed'))
    }

    this.waiting.length = 0
  }
}

const asker = new AskHandler()
const channel = await new Bootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineBasedFrameDecoder>(
        'framer',
        new LineBasedFrameDecoder({ maxLength: 1024 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<AskHandler>('ask', asker)
  })
  .connect({ hostname: '127.0.0.1', port: 9000 })

console.log(await asker.ask(channel, 'time?'))
```

The handler is created outside `handler` so you can call `ask` on it. With only one connection, that's fine on a client.

If the server can answer out of order, put an id on each request and keep the waiting promises in a `Map` keyed by it.

## Reconnecting

A client that has to stay connected, like a game server talking to a lobby service, should use `ReconnectingClient`. It dials again whenever the connection drops. After each failure it waits a little longer, plus some randomness to stop many clients retrying at the same moment.

```ts twoslash
import {
  Bootstrap,
  ReconnectingClient,
  StringEncoder,
  type Channel,
} from '@netifyjs/netify'

const bootstrap = new Bootstrap().handler((channel: Channel): void => {
  channel.pipeline.addLast<StringEncoder>('encoder', new StringEncoder())
})

const client = new ReconnectingClient(
  bootstrap,
  { hostname: '127.0.0.1', port: 7000 },
  { initialDelay: 250, maxDelay: 10_000 },
)

await client.start()

const channel = await client.waitForChannel()
channel.writeAndFlush('hello')
```

Every reconnect creates a new channel. Read `client.channel` or await `waitForChannel()` each time you need it. The callbacks and other settings are listed under [Reconnecting](/transports/tcp#reconnecting) on the TCP page.

## TLS and Unix sockets

TLS goes in `options`. `tls: true` trusts the usual public certificate authorities, and a self-signed certificate goes in as `ca`.

```ts twoslash
import { Bootstrap, type Channel } from '@netifyjs/netify'

const channel = await new Bootstrap()
  .options({ tls: true })
  .handler((channel: Channel): void => {})
  .connect({ hostname: 'example.com', port: 443 })
```

For a Unix socket, connect with a path, like `.connect({ unix: '/tmp/game.sock' })`. Both are covered in more detail under [TLS](/transports/tcp#tls).

## UDP

`DatagramBootstrap` connects a UDP socket to one server, after which packets you write go there without naming a recipient.

```ts twoslash
import {
  DatagramBootstrap,
  DatagramPacket,
  type DatagramChannel,
} from '@netifyjs/netify'

const channel = await new DatagramBootstrap()
  .handler((channel: DatagramChannel): void => {})
  .connect({ remoteHostname: '127.0.0.1', remotePort: 9000 })

channel.writeAndFlush(new DatagramPacket('ping'))
```

Replies arrive in `channelRead` as `DatagramPacket`s (see the [UDP client](/transports/udp#a-client)).

## Reliable UDP

`ReliableBootstrap` does a handshake on `connect` and hands back the server as a peer. Both sides must list the same lanes.

```ts twoslash
import { ReliableBootstrap, type DatagramChannel } from '@netifyjs/netify'

const { channel, peer } = await new ReliableBootstrap()
  .handler((channel: DatagramChannel): void => {})
  .connect({ hostname: '127.0.0.1', port: 7777 })

peer.send(0, 'hello')
```

A full client with a handler is on the [reliable UDP page](/transports/reliable#a-server-and-a-client).

## WebSocket

`WebSocketBootstrap` only does servers. In a browser or a quick script, use the built-in `WebSocket` (Bun has one too).

```ts
const socket = new WebSocket('ws://localhost:8080/play')

socket.onmessage = (message: MessageEvent): void => {
  console.log(message.data)
}

socket.onopen = (): void => {
  socket.send('hello')
}
```

If you want a pipeline on the client, run the WebSocket codec on a `Bootstrap` with `WebSocketClientProtocolHandler`, as in the [WebSocket client](/transports/websocket#a-client) example.

## HTTP

To call an API, use `fetch`. Netify's `HttpClientCodec` makes sense for HTTP inside your own protocol or when you need control over the connection, and there's an [example](/transports/http#a-client) on the HTTP page.

## Next

- [Testing](/production/testing) a server with clients like these
- [TCP](/transports/tcp), with every TLS and reconnect setting
