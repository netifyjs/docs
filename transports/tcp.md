---
title: TCP server and client in Bun
description: 'Run a TCP server with ServerBootstrap and connect with Bootstrap. Covers reconnecting clients, connection limits, TLS and Unix sockets.'
---

# TCP

TCP delivers every message in order. Browsers can't open TCP sockets, so they need [WebSocket](/transports/websocket).

`ServerBootstrap` accepts connections and `Bootstrap` dials out, on top of `Bun.listen` and `Bun.connect`.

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

`childHandler` runs once per connection to build its [pipeline](/guide/pipeline). Make fresh handlers in it, unless one is meant to be shared, like the owner of a room's `ChannelGroup`.

`options` applies to the listening socket and `childOptions` to each connection. `bind` resolves to a `ServerChannel`. `server.close()` closes every connection straight away. `server.drain({ timeout, signal })` stops accepting, fires `ShutdownEvent` on open channels and waits for them to close before closing the rest. `server.shutdownGracefully(timeout)` calls `drain({ timeout })` with a 10 second default.

### Writes

`write` and `writeAndFlush` return nothing. A flush during a read goes out when the read ends, so all replies to one chunk leave in one write. Await `channel.flushed()` to know the bytes reached the socket. See [writing](/guide/how-it-works#writing).

### Limits and timeouts

On the internet, set `maxConnections` and `maxConnectionsPerAddress`. A connection over either is dropped before a channel exists. Pass `admit` in `options` to filter remote IPs before allocating a channel, like checking a blocklist.

```ts twoslash
import { ServerBootstrap, type Channel } from '@netifyjs/netify'

const blocked = new Set<string>(['203.0.113.10'])

const server = await new ServerBootstrap()
  .options({
    maxConnections: 10_000,
    admit: (address: string): boolean => !blocked.has(address),
  })
  .childHandler((channel: Channel): void => {
    void channel
  })
  .bind({ port: 7000 })

const controller = new AbortController()
await server.drain({ timeout: 5000, signal: controller.signal })
```

`idleTimeout` closes quiet connections. Bun counts it in whole seconds and Netify rounds up. For finer timing, use the `IdleStateHandler` from [Handlers](/guide/handlers), as in [Spot dead connections](/recipes/heartbeats). `noDelay` is on by default.

`childOptions` also takes channel settings like the water marks and `maxPendingBytes`. A second call to `options` or `childOptions` replaces the first object. Every setting is in [`ServerOptions`](/reference/options#serveroptions) and [`SocketOptions`](/reference/options#socketoptions).

### More than one core

Pass `threads: 4` to `options` to hold the connections on four other threads. See [Connection threads](/scaling/workers#connection-threads).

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

A client has one channel, set up with `handler`. `connect` resolves once the channel is active and your setup has run, or rejects with `Connection failed`. Its `options` take the same socket settings as `childOptions`, plus `tls` and `connectTimeout`. Pass `{ signal }` as the second argument to `connect` to cancel a pending connection with an `AbortSignal`.

```ts twoslash
import { Bootstrap, type Channel } from '@netifyjs/netify'

const controller = new AbortController()
const channel = await new Bootstrap()
  .options({ connectTimeout: 3000 })
  .handler((child: Channel): void => {
    void child
  })
  .connect({ hostname: '127.0.0.1', port: 7000 }, { signal: controller.signal })

await channel.close()
```

## Reconnecting

`ReconnectingClient` dials again whenever the connection drops, with exponential backoff and jitter.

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

Set the handler before you pass the bootstrap in. Without `maxAttempts` it retries forever. The attempt count resets once a connection lasts a second. One that drops sooner counts as a failure.

Each reconnect makes a new channel, and the one from `start` goes stale. Read `client.channel` each time, or await `client.waitForChannel()`. The backoff settings are in [`ReconnectOptions`](/reference/options#reconnectoptions).

## TLS

Pass Bun's TLS settings to `options`. The pipeline stays the same.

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

For a certificate from a public authority, `tls: true` is enough.

To rotate certificates without dropping active connections, call `server.reloadTls(tls)`. Open channels keep running while new connections use the replacement certificates. With `reusePort: true`, the replacement listener binds before the old one stops so no connections are missed.

```ts twoslash
import { type ServerChannel } from '@netifyjs/netify'

declare const server: ServerChannel

await server.reloadTls({
  key: Bun.file('next-key.pem'),
  cert: Bun.file('next-cert.pem'),
})
```

## Unix sockets

On one machine, a Unix socket skips the network stack. Pass a `unix` path instead of a host and port.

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

On a Unix socket server, `server.address` is `{ unix }`. Reading `hostname` or `port` throws.

## Next

- [UDP](/transports/udp) for traffic that can afford to lose a packet
- [Codecs](/guide/codecs) to turn the raw bytes into messages
- [Shut down cleanly](/recipes/shutdown)
