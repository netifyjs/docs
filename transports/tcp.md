---
title: TCP server and client in Bun
description: 'Run a TCP server with ServerBootstrap and connect with Bootstrap. Covers reconnecting clients, connection limits, TLS and Unix sockets.'
---

# TCP

Pick TCP when your clients are native apps, game clients or other servers, and every message has to arrive in the order it was sent. Browsers can't open raw TCP sockets, so they need [WebSocket](/transports/websocket).

`ServerBootstrap` accepts connections and `Bootstrap` dials out. Both sit on top of `Bun.listen` and `Bun.connect`, and that's why TLS and Unix sockets work with the same code.

## A server

```ts twoslash
import {
  InboundHandlerAdapter,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Sends back whatever bytes it gets
 * @class
 */
class EchoHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Writes the bytes straight back
   * @param context where to write back
   * @param message the raw buffer that came in
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.writeAndFlush(message)
  }
}

const server = await new ServerBootstrap()
  .options({ maxConnections: 10_000, maxConnectionsPerAddress: 16 })
  .childOptions({ idleTimeout: 60_000 })
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<EchoHandler>('echo', new EchoHandler())
  })
  .bind({ hostname: '127.0.0.1', port: 7000 })

console.log(`Listening on ${server.hostname}:${String(server.port)}`)
```

Each accepted connection gets its own channel, and the function you pass to `childHandler` runs once per channel to build its pipeline (the chain of handlers that every message passes through, explained in [Pipeline](/guide/pipeline)). Make fresh handlers inside that function. The exception is a handler that's meant to be shared, like one that owns a room's `ChannelGroup`.

There are two kinds of settings. `options` applies to the listening socket, and `childOptions` applies to every connection it accepts. `bind` resolves to a `ServerChannel`, which you can stop in two ways: `server.close()` stops listening and closes every open connection straight away, while `server.shutdownGracefully(timeout)` gives them time to finish first.

### Writes

`write` and `writeAndFlush` return nothing. A flush made while a handler is handling a read goes out as soon as that read ends. Every reply to one chunk from the socket leaves in a single write. To know the bytes actually reached the socket, await `channel.flushed()` (more on this under [writing](/guide/how-it-works#writing)).

### Limits and timeouts

A server that faces the internet should set `maxConnections` and `maxConnectionsPerAddress`. A connection over either limit is dropped before a channel exists, and your handlers never see it. Most servers also want an `idleTimeout` to close connections that have gone quiet. Bun counts idle time in whole seconds and Netify rounds up. For anything finer, use the `IdleStateHandler` from [Handlers](/guide/handlers), set up as in [Spot dead connections](/recipes/heartbeats). `noDelay` is on by default.

`childOptions` also takes the channel settings, like the water marks and `maxPendingBytes`. Calling `options` or `childOptions` a second time replaces the first object rather than merging with it. Every setting is listed in [`ServerOptions`](/reference/options#serveroptions) and [`SocketOptions`](/reference/options#socketoptions).

## A client

```ts twoslash
import {
  Bootstrap,
  ByteBuf,
  InboundHandlerAdapter,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Prints what the server sends
 * @class
 */
class PrintHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Prints the bytes as text
   * @param context unused
   * @param message the buffer that came in
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (message instanceof ByteBuf) console.log(message.toString())
  }
}

const channel = await new Bootstrap()
  .handler((child: Channel): void => {
    child.pipeline.addLast<PrintHandler>('print', new PrintHandler())
  })
  .connect({ hostname: '127.0.0.1', port: 7000 })

channel.writeAndFlush(ByteBuf.fromString('hello'))
await channel.flushed()
```

A client has a single channel, so it uses `handler` where the server used `childHandler`. `connect` resolves once the channel is active and your setup function has run, and rejects with `Connection failed` if either goes wrong. Its `options` take the same socket settings as `childOptions`, plus `tls`.

## Reconnecting

Some clients need to stay connected for as long as the process runs, like a game server talking to a lobby service. Wrap the bootstrap in `ReconnectingClient` and it'll dial again whenever the connection drops. Between attempts it waits a little longer each time (exponential backoff), with some randomness added (jitter) so a crowd of clients doesn't retry at the same moment.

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
  {
    /**
     * Logs each connect
     * @param channel the new channel
     */
    onConnect: (channel: Channel): void => {
      console.log(`connected as ${String(channel.id)}`)
    },
    /**
     * Logs each retry
     * @param attempt counts from 1
     * @param delay the wait in ms
     */
    onRetry: (attempt: number, delay: number): void => {
      console.log(`retry ${String(attempt)} in ${String(delay)} ms`)
    },
  },
)

const channel = await client.start()
channel.writeAndFlush('hello')
await channel.flushed()
await client.stop()
```

Set the handler on the bootstrap before you pass it in. Unless you set `maxAttempts`, the client keeps trying forever. Once a connection has lasted a second the attempt count goes back to zero, but a connection that drops sooner counts as another failure and the wait keeps growing.

Every reconnect makes a new channel, and the one `start` gave you goes stale after the first drop. Read `client.channel` each time you need it, or await `client.waitForChannel()`. For the backoff settings, see [`ReconnectOptions`](/reference/options#reconnectoptions).

## TLS

To encrypt the connection, pass Bun's TLS settings to `options` on the server, the client or both. The pipeline stays the same.

::: code-group

```ts twoslash [server.ts]
import {
  LineBasedFrameDecoder,
  ServerBootstrap,
  StringDecoder,
  StringEncoder,
  type Channel,
} from '@netifyjs/netify'

const server = await new ServerBootstrap()
  .options({
    tls: {
      /**
       * Private key, PEM encoded
       */
      key: Bun.file('key.pem'),
      /**
       * Certificate chain, PEM encoded
       */
      cert: Bun.file('cert.pem'),
    },
  })
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineBasedFrameDecoder>(
        'framer',
        new LineBasedFrameDecoder({ maxLength: 1024 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
  })
  .bind({ port: 7443 })
```

```ts twoslash [client.ts]
import { Bootstrap, StringEncoder, type Channel } from '@netifyjs/netify'

const channel = await new Bootstrap()
  .options({
    tls: {
      /**
       * Self-signed certificate to trust
       */
      ca: Bun.file('cert.pem'),
      /**
       * Name the certificate was issued for
       */
      serverName: 'localhost',
    },
  })
  .handler((child: Channel): void => {
    child.pipeline.addLast<StringEncoder>('encoder', new StringEncoder())
  })
  .connect({ hostname: '127.0.0.1', port: 7443 })

channel.writeAndFlush('encrypted hello\n')
await channel.flushed()
```

:::

Here the client trusts a self-signed certificate through `ca`. When the server's certificate comes from a public authority, `tls: true` is enough.

## Unix sockets

When both ends run on the same machine, say a game server and a sidecar process, a Unix socket skips the network stack. Pass a `unix` path instead of a host and port.

```ts twoslash
import {
  Bootstrap,
  ServerBootstrap,
  StringDecoder,
  StringEncoder,
  type Channel,
} from '@netifyjs/netify'

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<StringDecoder>('decoder', new StringDecoder())
  })
  .bind({ unix: '/tmp/game.sock' })

const client = await new Bootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline.addLast<StringEncoder>('encoder', new StringEncoder())
  })
  .connect({ unix: '/tmp/game.sock' })

await client.close()
await server.close()
```

On a Unix socket server, `server.address` is `{ unix }`, and reading `hostname` or `port` throws.

## Next

- [UDP](/transports/udp) for traffic that can afford to lose a packet
- [Codecs](/guide/codecs) to turn the raw bytes into messages
- [Shut down cleanly](/recipes/shutdown)
