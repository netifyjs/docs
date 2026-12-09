---
title: Protocols quick start
description: 'Get a JSON lines game server running in a few minutes, with checked packets, and talk to it with nc.'
---

# Quick start

A small protocol of your own, running on Bun, that you can talk to from a terminal.

## Install

```sh
bun add @netifyjs/netify @netifyjs/protocol
```

Use the [TypeScript settings](/guide/installation#typescript-settings) from the main guide, with `experimentalDecorators` off.

## A JSON lines server

One JSON object per line, with a `type` that names the packet.

```ts twoslash
import { ServerBootstrap, type Channel } from '@netifyjs/netify'
import {
  Field,
  JsonProtocol,
  Packet,
  PacketDispatcher,
  type Session,
  type TextCodec,
  on,
} from '@netifyjs/protocol'

/**
 * Someone saying who they are
 * @class
 */
class Hello extends Packet.of({ name: Field.string({ min: 1, max: 32 }) }) {}

/**
 * The server's answer
 * @class
 */
class Welcome extends Packet.of({ text: Field.string() }) {}

/**
 * Says hello back
 * @class
 */
class Greeter {
  /**
   * Welcomes someone by name
   * @param session who said hello
   * @param packet the hello
   */
  @on<Hello>(Hello)
  public hello(session: Session, packet: Hello): void {
    session.send(Welcome.of({ text: `Hello, ${packet.name}` }))
  }
}

const protocol = JsonProtocol.of()
  .add<Hello>('hello', Hello, 'client')
  .add<Welcome>('welcome', Welcome, 'server')

const dispatcher = PacketDispatcher.of().add<Greeter>(new Greeter())

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<TextCodec>('lines', protocol.codec())
      .addLast<PacketDispatcher>('game', dispatcher)
  })
  .bind({ port: 7000 })
```

The third argument to `add` says which end sends the packet. `@on` calls `hello` for every `Hello` that arrives.

Type a line into `nc`:

```sh
nc 127.0.0.1 7000
{"type":"hello","name":"Ada"}
```

The server answers with `{"type":"welcome","text":"Hello, Ada"}`. A name over 32 characters, a missing `name` or a key the schema doesn't have closes the connection.

## Next

- [Packets](/protocols/packets): fields, limits and checks
- [Formats](/protocols/formats): the same server on binary, XML, MessagePack or WebSocket
- [Clients](/protocols/clients): Netify clients and load-test bots
- [Across cores](/protocols/scaling): the server on every core
