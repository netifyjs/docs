---
title: Protocols
description: 'Run SmartFoxServer Pro, SmartFoxServer 2X or Photon clients against a Netify server, or write a wire protocol of your own.'
---

# Protocols

With `@netifyjs/protocol` you can run a game server that existing SmartFoxServer or Photon clients connect to unchanged, or build a protocol of your own from the same parts. If you'd like something running before you read any explanation, go to the [Quick start](/protocols/quickstart).

## What it's for

Usually you've got a game whose clients are already in players' hands. They speak one particular wire format, and a replacement server has to match it byte for byte. The package does that for three well-known servers. The clients keep working, and the server behind them becomes a Netify pipeline written in TypeScript that you can test and change like any other code.

You might also be designing a format of your own. The ready-made protocols are built from a handful of classes, and nothing stops you using the same classes for yours.

## Install

```sh
bun add @netifyjs/netify @netifyjs/protocol
```

Like Netify, it ships as TypeScript source and needs the same [TypeScript settings](/guide/installation#typescript-settings).

## What's in it

| Import                            | What you get                                                        |
| --------------------------------- | ------------------------------------------------------------------- |
| `@netifyjs/protocol`              | `Protocol`, `PacketCodec`, `FormatRegistry` and the dispatcher      |
| `@netifyjs/protocol/smartfox/pro` | [SmartFoxServer Pro](/protocols/smartfox-pro), zones and BlueBox    |
| `@netifyjs/protocol/smartfox/x2`  | [SmartFoxServer 2X](/protocols/smartfox-2x), with UDP and WebSocket |
| `@netifyjs/protocol/photon`       | [Photon](/protocols/photon), with its Name, Master and Game servers |
| `@netifyjs/protocol/scale`        | [Running a protocol on several cores](/protocols/scaling)           |

## How the parts fit

All the protocols in the package are put together the same way. You build one `Protocol` for the whole server, and it knows the wire format. From it, each connection gets a codec: a pipeline handler that turns incoming bytes into packet objects and the packets you send back into bytes. Behind the codec sits a `PacketDispatcher`, which calls the method you wrote for whichever packet arrived.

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

Because the codec and the dispatcher are ordinary handlers, anything else in Netify fits around them. Put an `IdleStateHandler` in front to catch clients that went quiet, say, or turn on TLS in the bootstrap, or add handlers of your own after the dispatcher.

Your game code goes in a class. Each method has a decorator naming the packet it handles, and it's called with the player's session and the packet, already typed.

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

`session.send` doesn't wait for the socket. The reply is queued and goes out in one write with everything else from the same read (the [write model](/guide/how-it-works#writing) has the details). If a method has to wait on a database or another service, make it `async`. Later packets from that client are held back until it finishes.

These are standard decorators. You don't need `experimentalDecorators` or `reflect-metadata`.

## Next

- [Quick start](/protocols/quickstart): a running server for each protocol, with a client connected
- [Your own protocol](/protocols/custom): designing a binary protocol from scratch
- [Clients](/protocols/clients): every way to connect to these servers, including bots for load tests
