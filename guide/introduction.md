---
title: Introduction
description: 'Netify is a Netty-style networking library for Bun, where TCP, UDP and WebSocket servers are built from small handler classes chained into a pipeline.'
---

<script setup>
import { data as release } from '../.vitepress/theme/release/index.data.ts'
import { LatestRelease } from '../.vitepress/theme/utils/release/index.ts'

const version = LatestRelease.use(release.version)
</script>

# Introduction

Netify lets you write network servers and clients in TypeScript on Bun, over TCP, UDP or WebSocket. It was made with multiplayer game servers and chat servers in mind, where you usually speak your own protocol. It sits directly on Bun's sockets and pulls in no runtime dependencies.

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

When a client connects, `childHandler` sets up that connection's pipeline by chaining handler classes together. Incoming data runs through them in order and your replies go back through them the other way. Here there's only one, and it writes back whatever it reads. In a real server you'd put codecs ahead of it (handlers that cut raw bytes into lines, binary frames or objects), so by the time your own handler runs it gets whole messages.

The design is borrowed from Netty, the Java framework behind a lot of large game and chat servers. You don't need to know it. If you do, most of the class names will look familiar.

Netify is at <code>{{ version ?? 'beta' }}</code>. The API is settled, but it can still change before 1.0 if beta feedback calls for it.

## Who it's for

Netify fits when you're designing your own protocol, say for a game server, a chat service, a proxy or a device gateway. If you've ever written a `data` callback that slices buffers by hand and keeps half a message around while it waits for more, that's the code Netify replaces.

For a website or a JSON API you're better off with a web framework. Netify's HTTP support is a set of codecs with no router, meant for servers where HTTP is one protocol among several, or a game server that needs a small endpoint on the side.

## Where to start

If you're new, start with [Your first server](/guide/first-server). It builds the echo server above step by step and finishes with a small chat room. After that, the [tutorial](/tutorial/) builds a complete game server, with logins, rooms, a game loop and a browser client. Once you want to know what's going on underneath, read [How it works](/guide/how-it-works).

## What's in it

| Transport    | What you get                                               |
| ------------ | ---------------------------------------------------------- |
| TCP          | Servers and clients, with TLS and Unix sockets             |
| UDP          | Datagram servers and clients                               |
| Reliable UDP | Ordered and unordered lanes over one UDP socket, for games |
| WebSocket    | A native `Bun.serve` server with rooms, or codecs on TCP   |
| HTTP/1.1     | Codecs only, with no router                                |

There are also [codecs](/guide/codecs) for the usual ways of splitting a stream into messages, plus handlers for idle connections, timeouts, metrics and logging. `Cluster` and `WorkerGroup` spread a server over more than one core. Each transport has its own page, starting with [TCP](/transports/tcp).

## Coming from Netty

[From Netty](/migrating/netty) lines the class names up side by side and lists the few things that behave differently.
