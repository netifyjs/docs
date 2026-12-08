---
title: Protocols
description: 'Write your own game protocol on Netify, with packets, formats, a codec and a dispatcher that calls your methods for each packet.'
---

# Protocols

`@netifyjs/protocol` is for writing your own game protocol on Netify. You describe the packets, and it reads them off the socket and calls your methods. For something running straight away, go to the [Quick start](/protocols/quickstart).

## What it's for

Every game server ends up with the same parts: frames cut out of a stream, a table of opcodes, a switch over packet types and some state per connection. The package has a class for each, and they sit in an ordinary Netify pipeline.

It doesn't pick a format for you. Length-prefixed binary, JSON lines or a format your game already speaks all fit.

## Install

```sh
bun add @netifyjs/netify @netifyjs/protocol
```

It ships as TypeScript source and needs the same [TypeScript settings](/guide/installation#typescript-settings) as Netify.

## What's in it

Everything comes from `@netifyjs/protocol`.

| Part                     | What it does                                                         |
| ------------------------ | -------------------------------------------------------------------- |
| `PacketFormat`           | Reads and writes one kind of packet                                  |
| `FormatRegistry`         | Finds a format by opcode when reading and by class when writing      |
| `Protocol`               | Knows the wire format, hands out codecs and turns packets into bytes |
| `PacketCodec`            | Cuts the stream into packets and sends outbound ones to the protocol |
| `PacketDispatcher`       | Calls your method for each packet                                    |
| `@on`, `@keyed`, `@when` | Route by packet class, by a field's value or by connection event     |
| `Session`                | One per connection, with the logged-in user and `send`               |
| `Opened`, `Closed`       | Events for a connection opening and closing                          |
| `DirectWriter`           | Writes busy packets straight into the socket's buffer                |

## How the parts fit

One `Protocol` per server knows the wire format. Each connection gets a codec from it, a handler that turns bytes into packets and back. A `PacketDispatcher` behind it calls your method for each packet.

```ts twoslash
import { PacketCodec, Protocol } from '@netifyjs/protocol'

type Player = { readonly name: string }
declare class ChatCodec extends PacketCodec<object> {
  public constructor(protocol: ChatProtocol)
  protected decode(): void
}
declare class ChatProtocol extends Protocol {
  public constructor(role: 'server' | 'client')
  public codec(): ChatCodec
  public encode(packet: unknown): Uint8Array | null
}
// ---cut---
import { ServerBootstrap, type Channel } from '@netifyjs/netify'
import { PacketDispatcher } from '@netifyjs/protocol'

const protocol = new ChatProtocol('server')
const dispatcher = PacketDispatcher.of<Player>()

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<ChatCodec>('chat', protocol.codec())
      .addLast<PacketDispatcher<Player>>('game', dispatcher)
  })
  .bind({ port: 7000 })
```

Both are ordinary handlers, and anything else in Netify fits around them, like an `IdleStateHandler` or TLS.

Each method in your game class has a decorator naming its packet. It gets the player's session and the typed packet.

```ts twoslash
import { PacketDispatcher } from '@netifyjs/protocol'

type Player = { readonly name: string }
declare class Chat {
  public readonly text: string
  private constructor()
  public static of(text: string): Chat
}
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
    session.send(Chat.of(`You said ${packet.text}`))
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
- [Your own protocol](/protocols/custom): designing a binary protocol from scratch
- [Clients](/protocols/clients): connecting from Bun, waiting for replies and load testing
