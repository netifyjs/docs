---
title: TCP, UDP and WebSocket clients in Bun
description: 'Connect to servers from Bun or Node.js with Netify. TCP clients with framing and replies, reconnecting, TLS, UDP, reliable UDP, WebSocket and HTTP.'
---

# Clients

Clients use the same pipeline as servers, so your codecs and handlers work on both.

| Transport    | Client                                         |
| ------------ | ---------------------------------------------- |
| TCP and Unix | `Bootstrap`                                    |
| UDP          | `DatagramBootstrap` with `connect`             |
| Reliable UDP | `ReliableBootstrap` with `connect`             |
| WebSocket    | Bun's `WebSocket`, or the codec on `Bootstrap` |
| HTTP         | `HttpClientCodec` on `Bootstrap`               |

## TCP

Pass your setup function to `handler` and call `connect`.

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

`channel.writeAndFlush('hi')` goes through the whole pipeline and returns straight away. To wait until the bytes are on the socket, `await channel.flushed()`.

## Waiting for a reply

This handler keeps a promise per question and settles them as answers come back in order.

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

The handler is created outside `handler` so you can call `ask` on it. That's fine with one connection.

If the server can answer out of order, give each request an id and keep the promises in a `Map`.

## Reconnecting

`ReconnectingClient` dials again whenever the connection drops, waiting longer after each failure, with some jitter.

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

Every reconnect makes a new channel. Read `client.channel` or await `waitForChannel()` each time. The other settings are under [Reconnecting](/transports/tcp#reconnecting).

| Member                           | What it does                                       |
| -------------------------------- | -------------------------------------------------- |
| `redirect(address)`              | Hangs up and connects somewhere else straight away |
| `target`                         | Where it connects to now                           |
| `attributes`                     | State that outlives each connection                |
| `ReconnectingClient.of(channel)` | The client that opened a channel, or null          |

Protocol clients use these to [follow a player between shards](/protocols/scaling#the-client).

## Connection pools

`ChannelPool` keeps a bounded pool of reusable outbound channels to an upstream server, queuing callers up to `maxWaiters`, expiring idle connections above `min` and discarding broken sockets on release.

```ts twoslash
import {
  Bootstrap,
  ChannelPool,
  StringEncoder,
  type Channel,
} from '@netifyjs/netify'

const bootstrap = new Bootstrap().handler((channel: Channel): void => {
  channel.pipeline.addLast<StringEncoder>('encoder', new StringEncoder())
})

const pool = ChannelPool.of({
  bootstrap,
  address: { hostname: '127.0.0.1', port: 7000 },
  min: 2,
  max: 16,
  acquireTimeout: 2000,
  idleTimeout: 30_000,
})

await pool.warm()

await pool.withChannel(async (channel: Channel): Promise<void> => {
  channel.writeAndFlush('ping')
  await channel.flushed()
})

await pool.drain({ timeout: 5000 })
```

Call `pool.acquire()` and `pool.release(channel)` directly if you need manual control, or `pool.discard(channel)` after a protocol error so the slot opens a fresh connection. `ChannelPool` implements `drain()` and `close()`, so it plugs straight into `Shutdown.watch([pool])`.

## TLS and Unix sockets

`tls: true` trusts the usual public certificate authorities. A self-signed certificate goes in as `ca`.

```ts twoslash
import { Bootstrap, type Channel } from '@netifyjs/netify'

const channel = await new Bootstrap()
  .options({ tls: true })
  .handler((channel: Channel): void => {})
  .connect({ hostname: 'example.com', port: 443 })
```

For a Unix socket, connect with `.connect({ unix: '/tmp/game.sock' })`. There's more under [TLS](/transports/tcp#tls).

## UDP

`DatagramBootstrap` connects a UDP socket to one server, and packets you write go there.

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

`ReliableBootstrap` handshakes on `connect` and gives you the server as a peer. Both sides must list the same lanes.

```ts twoslash
import { ReliableBootstrap, type DatagramChannel } from '@netifyjs/netify'

const { channel, peer } = await new ReliableBootstrap()
  .handler((channel: DatagramChannel): void => {})
  .connect({ hostname: '127.0.0.1', port: 7777 })

peer.send(0, 'hello')
```

A full client with a handler is on the [reliable UDP page](/transports/reliable#a-server-and-a-client).

## WebSocket

`WebSocketBootstrap` only does servers. Use the built-in `WebSocket`, which Bun has too.

```ts
const socket = new WebSocket('ws://localhost:8080/play')

socket.onmessage = (message: MessageEvent): void => {
  console.log(message.data)
}

socket.onopen = (): void => {
  socket.send('hello')
}
```

For a pipeline, run the WebSocket codec on a `Bootstrap` with `WebSocketClientProtocolHandler`, as in the [WebSocket client](/transports/websocket#a-client).

## HTTP

To call an API, use `fetch`. `HttpClientCodec` is for HTTP inside your own protocol or full control of the connection. There's an [example](/transports/http#a-client) on the HTTP page.

## Next

- [Testing](/production/testing) a server with clients like these
- [TCP](/transports/tcp), with every TLS and reconnect setting
