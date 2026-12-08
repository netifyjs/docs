---
title: Packets over UDP
description: 'Send schema packets over plain UDP or reliable UDP, one packet per datagram, with a reliable UDP lane picked for each packet class.'
---

# UDP

Every format sends one packet per datagram over [UDP](/transports/udp) and one per message over [reliable UDP](/transports/reliable). The bytes are the same as on a stream, so one protocol serves TCP, WebSocket and UDP players at once.

## Reliable UDP

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
/**
 * A line said in a room
 * @class
 */
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}
// ---cut---
import { ReliableBootstrap, type DatagramChannel } from '@netifyjs/netify'
import {
  BinaryProtocol,
  Opened,
  PacketDispatcher,
  on,
  when,
  type ReliableCodec,
  type Session,
} from '@netifyjs/protocol'

/**
 * Where a player is heading
 * @class
 */
class Move extends Packet.of({ x: Field.int16(), y: Field.int16() }) {}

const protocol = BinaryProtocol.of({ length: 2, opcode: 1 })
  .add<Chat>(1, Chat)
  .add<Move>(2, Move)
const room = protocol.group<string>()

/**
 * Everyone in one place
 * @class
 */
class Lobby {
  /**
   * Lets a player in
   * @param session the new player
   */
  @when<Opened>(Opened)
  public opened(session: Session<string>): void {
    room.add(session)
  }

  /**
   * Passes a step on to everyone else
   * @param session who moved
   * @param packet where to
   */
  @on<Move>(Move)
  public move(session: Session<string>, packet: Move): void {
    room.send(packet, session)
  }
}

const dispatcher = PacketDispatcher.of().add<Lobby>(new Lobby())

await new ReliableBootstrap()
  .handler((channel: DatagramChannel): void => {
    channel.pipeline
      .addLast<ReliableCodec>(
        'game',
        protocol.reliable({ lanes: new Map([[Move, 1]]) }),
      )
      .addLast<PacketDispatcher>('rooms', dispatcher)
  })
  .bind({ port: 7000 })
```

Each peer gets its own `Session`, with `Opened` and `Closed` as it connects and leaves. `session.send` and groups pick the lane from the packet's class.

| Option  | Default | What it sets                      |
| ------- | ------- | --------------------------------- |
| `lane`  | `0`     | Lane for packets not in `lanes`   |
| `lanes` | none    | A `Map` from packet class to lane |

With the default lanes, `Move` above goes out unreliable on lane 1 and `Chat` stays reliable and ordered on lane 0. A peer that sends a message that doesn't decode is closed. Everyone else stays connected, and `codec.refused` counts it.

On the client, add the same codec and talk through the server's session.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}
// ---cut---
import { ReliableBootstrap, type DatagramChannel } from '@netifyjs/netify'
import { BinaryProtocol, ReliableCodec } from '@netifyjs/protocol'

const protocol = BinaryProtocol.of({
  length: 2,
  opcode: 1,
  role: 'client',
}).add<Chat>(1, Chat)

const client = await new ReliableBootstrap()
  .handler((channel: DatagramChannel): void => {
    channel.pipeline.addLast<ReliableCodec>('game', protocol.reliable())
  })
  .connect({ hostname: '127.0.0.1', port: 7000 })

const codec = ReliableCodec.on(client.channel)
codec
  ?.session<string>(client.channel, client.peer)
  .send(Chat.of({ room: 1, text: 'hi' }))
```

## Plain UDP

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}
declare const protocol: import('@netifyjs/protocol').BinaryProtocol
declare const dispatcher: import('@netifyjs/protocol').PacketDispatcher
// ---cut---
import { DatagramBootstrap, type Channel } from '@netifyjs/netify'
import type { DatagramCodec, PacketDispatcher } from '@netifyjs/protocol'

await new DatagramBootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline
      .addLast<DatagramCodec>('game', protocol.datagram())
      .addLast<PacketDispatcher>('rooms', dispatcher)
  })
  .bind({ port: 7001 })
```

Each datagram arrives with a session for its sender, and `session.send` replies to that address. There are no connections, so there's no `Opened` or `Closed` and senders can't join groups. A datagram that doesn't decode, or has bytes left over, is dropped and counted in `refused`.

A client that `connect`s its socket can write packets straight to the channel.

```ts
client.writeAndFlush(Chat.of({ room: 1, text: 'hi' }))
```

## Your own protocol

UDP needs `decode(input)`, which reads one packet from a buffer or returns null. The built-in formats have it. A [protocol of your own](/protocols/custom) throws `Protocol has no decode` without it.

## Next

- [Versions](/protocols/versions): agree on a version before anything else
- [Reliable UDP](/transports/reliable): lanes, limits and encryption
