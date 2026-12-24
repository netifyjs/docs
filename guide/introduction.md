---
title: Introduction
description: 'Netify is a Netty-style networking library for Bun and Node.js, where TCP, UDP and WebSocket servers are built from small handler classes chained into a pipeline.'
---

<script setup>
import { data as release } from '../.vitepress/theme/release/index.data.ts'
import { LatestRelease } from '../.vitepress/theme/utils/release/index.ts'

const version = LatestRelease.use(release.version)
</script>

# Introduction

NetifyJS is for writing network servers and clients in TypeScript on Bun, over TCP, UDP or WebSocket. It sits directly on Bun's sockets and has no runtime dependencies.

This is a complete TCP echo server:

```ts twoslash
import {
  InboundHandlerAdapter,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Sends back whatever it gets
 * @class
 */
class EchoHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Writes the bytes straight back
   * @param context where this handler sits
   * @param message bytes that came in
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.writeAndFlush(message)
  }
}

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<EchoHandler>('echo', new EchoHandler())
  })
  .bind({ port: 9000 })
```

`childHandler` builds each connection's pipeline, a chain of handler classes. Data comes in through them in order and replies go back the other way. In a real server, codecs ahead of your handler hand it whole messages.

The design comes from Netty, the Java framework. If you know it, most class names will look familiar.

Netify is at <code>{{ version ?? '1.0.0' }}</code>. Public APIs follow semantic versioning.

## Who it's for

It fits servers that speak their own protocol, like game servers, chat, proxies or device gateways. It replaces the `data` callback that slices buffers by hand.

For a website or a JSON API, use a web framework. Netify's HTTP support is codecs with no router, for servers where HTTP is one protocol among several.

## Where to start

Start with [Your first server](/guide/first-server), which ends with a small chat room. The [tutorial](/tutorial/) then builds a game server with logins, rooms, a game loop and a browser client. [How it works](/guide/how-it-works) covers what's underneath.

## What's in it

| Transport    | What you get                                               |
| ------------ | ---------------------------------------------------------- |
| TCP          | Servers and clients, with TLS and Unix sockets             |
| UDP          | Datagram servers and clients                               |
| Reliable UDP | Ordered and unordered lanes over one UDP socket, for games |
| WebSocket    | A native `Bun.serve` server with rooms, or codecs on TCP   |
| HTTP/1.1     | Codecs only, with no router                                |

There are [codecs](/guide/codecs) for splitting a stream into messages, and handlers for idle connections, timeouts, metrics and logging. [`threads`](/scaling/workers#connection-threads), `Cluster` and `WorkerGroup` spread a server over several cores. Each transport has its own page, starting with [TCP](/transports/tcp).

## Coming from Netty

[From Netty](/migrating/netty) maps the class names and lists what behaves differently.
