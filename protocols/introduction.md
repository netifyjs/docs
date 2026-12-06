---
title: Protocols
description: 'Move an existing game server to Netify and keep its clients. Use a ready-made protocol for SmartFoxServer Pro, SmartFoxServer 2X or Photon, or write your own.'
---

# Protocols

`@netifyjs/protocol` is a second package that sits on top of Netify. It's there for moving a game you already run. Your clients keep the bytes they send today, and the server behind them becomes a Netify pipeline.

There are two ways to use it. If your game runs on a server the package already speaks, start from that protocol and add your game logic. If it runs on something of your own, the same package has the parts for writing that protocol yourself.

## Install

```sh
bun add @netifyjs/netify @netifyjs/protocol
```

It ships as TypeScript source, like Netify. The [TypeScript settings](/guide/installation#typescript-settings) are the same.

## What's in it

| Import                            | What you get                                                        |
| --------------------------------- | ------------------------------------------------------------------- |
| `@netifyjs/protocol`              | `Protocol`, `PacketCodec`, `FormatRegistry` and the dispatcher      |
| `@netifyjs/protocol/smartfox/pro` | [SmartFoxServer Pro](/protocols/smartfox-pro), zones and BlueBox    |
| `@netifyjs/protocol/smartfox/x2`  | [SmartFoxServer 2X](/protocols/smartfox-2x), with UDP and web       |
| `@netifyjs/protocol/photon`       | [Photon](/protocols/photon), with its Name, Master and Game servers |
| `@netifyjs/protocol/scale`        | [Running a protocol on several cores](/protocols/scaling)           |

## How the parts fit

Every protocol has the same three parts. A `Protocol` knows the wire format. Its codec is a pipeline handler that turns bytes into packet objects and back. A `PacketDispatcher` sits after it and calls your methods, one per packet.

```ts twoslash
import { ServerBootstrap, type Channel } from '@netifyjs/netify'
import { PacketDispatcher, type Session } from '@netifyjs/protocol'
import {
  RawReply,
  type RawRequest,
  SmartFoxPro,
  type SmartFoxProCodec,
  type User,
  raw,
} from '@netifyjs/protocol/smartfox/pro'
// ---cut---
const smartfox = SmartFoxPro.server()
const dispatcher = PacketDispatcher.of<User>()

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<SmartFoxProCodec>('smartfox', smartfox.codec())
      .addLast<PacketDispatcher<User>>('game', dispatcher)
  })
  .bind({ port: 9339 })
```

The codec and the dispatcher are ordinary handlers. Anything else Netify has goes in the same pipeline: an `IdleStateHandler` in front, TLS on the bootstrap, your own handlers after the dispatcher.

Your game code is a class with decorated methods. Each one gets the session and a typed packet.

```ts twoslash
import { ServerBootstrap, type Channel } from '@netifyjs/netify'
import { PacketDispatcher, type Session } from '@netifyjs/protocol'
import {
  RawReply,
  type RawRequest,
  SmartFoxPro,
  type SmartFoxProCodec,
  type User,
  raw,
} from '@netifyjs/protocol/smartfox/pro'

const dispatcher = PacketDispatcher.of<User>()
// ---cut---
class MoveHandler {
  @raw('move')
  public move(session: Session<User>, packet: RawRequest): void {
    session.send(RawReply.of(['moved', ...packet.parameters]))
  }
}

dispatcher.add<MoveHandler>(new MoveHandler())
```

`session.send` returns straight away. The reply goes out with everything else written during the read, in one write to the socket. A method can be `async` if it has to wait on something, and later packets from that client wait for it. [How it works](/guide/how-it-works#writing) has the details.

The decorators are standard ones. You don't need `experimentalDecorators` or `reflect-metadata`.

## Next

- [Your own protocol](/protocols/custom) builds a small binary protocol from nothing.
- [SmartFoxServer Pro](/protocols/smartfox-pro), [SmartFoxServer 2X](/protocols/smartfox-2x) and [Photon](/protocols/photon) cover the ready-made ones.
- [Across cores](/protocols/scaling) shows how each of them runs under `Cluster`, shards and gateways.
