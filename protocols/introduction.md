---
title: Protocols
description: 'Write your own game protocol on Netify. Describe packets once, send them as binary, JSON, XML or MessagePack, and have a dispatcher call your methods for each one.'
---

# Protocols

`@netifyjs/protocol` is for writing your own game protocol on Netify. You describe the packets once, pick a format, and it reads them off the socket, checks every value and calls your methods. For something running straight away, go to the [Quick start](/protocols/quickstart).

## What it's for

Every game server ends up with the same parts: frames cut out of a stream, a table of opcodes, a switch over packet types and some state per connection. The package has a class for each, and they sit in an ordinary Netify pipeline.

Packets come from a schema, and binary, JSON, XML and MessagePack all read and write them from it. A format nothing covers fits too, with your own codec.

## Install

```sh
bun add @netifyjs/netify @netifyjs/protocol
```

It ships as TypeScript source and needs the same [TypeScript settings](/guide/installation#typescript-settings) as Netify.

## What's in it

Everything comes from `@netifyjs/protocol`.

| Part                      | What it does                                                     |
| ------------------------- | ---------------------------------------------------------------- |
| `Packet`, `Field`         | Describe a packet's fields, limits and types                     |
| `BinaryProtocol`          | Length-prefixed frames with an opcode                            |
| `JsonProtocol`            | JSON lines, or JSON text messages on WebSocket                   |
| `XmlProtocol`             | XML documents ended by a null byte or a newline                  |
| `MessagePackProtocol`     | Length-prefixed MessagePack maps                                 |
| `PacketGroup`             | Encodes a packet once for a whole room                           |
| `PacketDispatcher`        | Calls your method for each packet                                |
| `@on`, `@keyed`, `@when`  | Route by packet class, by a field's value or by connection event |
| `Guards`                  | Rate limits, custom checks and version or feature guards         |
| `Session`                 | One per connection, with the logged-in user, `send` and `move`   |
| `Opened`, `Closed`        | Events for a connection opening and closing                      |
| `Moved`, `Blocked`        | Events for a player changing shard and a packet turned away      |
| `ProtocolServer`          | One protocol on TCP, WebSocket and UDP at once                   |
| `ProtocolClient`          | A client for Bun, Node.js and the browser                        |
| `Entity`, `SyncWorld`     | A world where each player gets what changed near them            |
| `Protocol`, `PacketCodec` | Bases for a wire format of your own                              |

## How the parts fit

One protocol per server knows the packets. Each connection gets a codec from it, a handler that turns bytes into packets and back. A `PacketDispatcher` behind it calls your method for each packet.

```ts twoslash
import { ServerBootstrap, type Channel } from '@netifyjs/netify'
import {
  BinaryProtocol,
  Field,
  Packet,
  PacketDispatcher,
  type BinaryCodec,
} from '@netifyjs/protocol'

type Player = { readonly name: string }

/**
 * A line of chat
 * @class
 */
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}

const protocol = BinaryProtocol.of({ length: 2, opcode: 1 }).add<Chat>(1, Chat)
const dispatcher = PacketDispatcher.of<Player>()

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<BinaryCodec>('chat', protocol.codec())
      .addLast<PacketDispatcher<Player>>('game', dispatcher)
  })
  .bind({ port: 7000 })
```

Both are ordinary handlers, and anything else in Netify fits around them, like an `IdleStateHandler` or TLS.

Each method in your game class has a decorator naming its packet. It gets the player's session and the typed packet.

```ts twoslash
import { Field, Packet, PacketDispatcher } from '@netifyjs/protocol'

type Player = { readonly name: string }
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
declare const dispatcher: PacketDispatcher<Player>
// ---cut---
import { type Session, on } from '@netifyjs/protocol'

/**
 * Answers chat lines
 * @class
 */
class Echo {
  /**
   * Says a line back
   * @param session who said it
   * @param packet their line
   */
  @on<Chat>(Chat)
  public chat(session: Session<Player>, packet: Chat): void {
    session.send(Chat.of({ text: `You said ${packet.text}` }))
  }
}

dispatcher.add<Echo>(new Echo())
```

`session.send` queues the reply, and it goes out with everything else from the same read (see the [write model](/guide/how-it-works#writing)). A method can be `async`. Later packets from that client wait until it finishes.

These are standard decorators, with no `experimentalDecorators` or `reflect-metadata`.

## Scaling

A protocol runs under Netify's [clustering](/scaling/clustering), [sharding](/scaling/sharding) and [gateways](/scaling/games#gateways) like any other pipeline. [Across cores](/protocols/scaling) shows rooms living on shards, with players handed between them.

## Next

- [Quick start](/protocols/quickstart): a JSON lines server you can talk to with `nc`
- [Packets](/protocols/packets): fields, limits and checks
- [Guards](/protocols/guards): rate limits and checks in front of a handler
- [Formats](/protocols/formats): binary, JSON, XML, MessagePack and WebSocket
- [Your own protocol](/protocols/custom): a wire format of your own
- [Servers](/protocols/servers) and [clients](/protocols/clients): one call each, on every transport
- [Entities](/protocols/entities): share a world with your players
- [Movement](/protocols/movement): smooth it out and hide the delay
- [Resume](/protocols/resume): carry on after a dropped connection
