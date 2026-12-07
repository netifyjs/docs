---
title: Protocols
description: 'Run SmartFoxServer Pro, SmartFoxServer 2X or Photon clients against a Netify server, or write a wire protocol of your own.'
---

# Protocols

`@netifyjs/protocol` runs servers that existing SmartFoxServer and Photon clients connect to unchanged. You can also build your own protocol from the same parts. For something running straight away, go to the [Quick start](/protocols/quickstart).

## What it's for

Clients already in players' hands need a server that matches their wire format byte for byte. The package does that for three servers, and the server behind them is a Netify pipeline in TypeScript.

The same classes work for a format of your own.

## Install

```sh
bun add @netifyjs/netify @netifyjs/protocol
```

It ships as TypeScript source and needs the same [TypeScript settings](/guide/installation#typescript-settings) as Netify.

## What's in it

| Import                            | What you get                                                        |
| --------------------------------- | ------------------------------------------------------------------- |
| `@netifyjs/protocol`              | `Protocol`, `PacketCodec`, `FormatRegistry` and the dispatcher      |
| `@netifyjs/protocol/smartfox/pro` | [SmartFoxServer Pro](/protocols/smartfox-pro), zones and BlueBox    |
| `@netifyjs/protocol/smartfox/x2`  | [SmartFoxServer 2X](/protocols/smartfox-2x), with UDP and WebSocket |
| `@netifyjs/protocol/photon`       | [Photon](/protocols/photon), with its Name, Master and Game servers |
| `@netifyjs/protocol/scale`        | [Running a protocol on several cores](/protocols/scaling)           |

## How the parts fit

One `Protocol` per server knows the wire format. Each connection gets a codec from it, a handler that turns bytes into packets and back. A `PacketDispatcher` behind it calls your method for each packet.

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

Both are ordinary handlers, and anything else in Netify fits around them, like an `IdleStateHandler` or TLS.

Each method in your game class has a decorator naming its packet. It gets the player's session and the typed packet.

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

`session.send` queues the reply, and it goes out with everything else from the same read (see the [write model](/guide/how-it-works#writing)). A method can be `async`. Later packets from that client wait until it finishes.

These are standard decorators, with no `experimentalDecorators` or `reflect-metadata`.

## Next

- [Quick start](/protocols/quickstart): a running server for each protocol, with a client connected
- [Your own protocol](/protocols/custom): designing a binary protocol from scratch
- [Clients](/protocols/clients): every way to connect to these servers, including bots for load tests
