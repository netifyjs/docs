---
title: Formats
description: 'Send the same schema packets as length-prefixed binary, JSON, XML or MessagePack, over TCP, TLS or WebSocket, with every value checked.'
---

# Formats

Each format takes the [packets](/protocols/packets) you add to it and hands out a codec per connection.

| Format      | Class                 | On a stream                | On a WebSocket          | Names packets by |
| ----------- | --------------------- | -------------------------- | ----------------------- | ---------------- |
| Binary      | `BinaryProtocol`      | Length, opcode, fields     | Binary messages         | Opcode           |
| JSON        | `JsonProtocol`        | One object per line        | One text message each   | `type` key       |
| XML         | `XmlProtocol`         | One document per null byte | One text message each   | Root element     |
| MessagePack | `MessagePackProtocol` | Length, then a map         | One binary message each | `type` key       |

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
import { ServerBootstrap, type Channel } from '@netifyjs/netify'
import {
  BinaryProtocol,
  PacketDispatcher,
  type BinaryCodec,
} from '@netifyjs/protocol'

const protocol = BinaryProtocol.of({ length: 2, opcode: 1 }).add<Chat>(1, Chat)
const dispatcher = PacketDispatcher.of()

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<BinaryCodec>('game', protocol.codec())
      .addLast<PacketDispatcher>('rooms', dispatcher)
  })
  .bind({ port: 7000 })
```

Swap `BinaryProtocol` for any other format and the rest stays the same.

## Binary

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}
// ---cut---
import { BinaryProtocol } from '@netifyjs/protocol'

const protocol = BinaryProtocol.of({ length: 2, opcode: 1 }).add<Chat>(1, Chat)

protocol.encode(Chat.of({ room: 7, text: 'hi' }))
// [0, 7,  1,  0, 7,  0, 2, 104, 105]
//  length op  room   text
```

| Option           | Default               | What it sets                              |
| ---------------- | --------------------- | ----------------------------------------- |
| `length`         | Required              | Bytes in each frame's length: 1, 2 or 4   |
| `opcode`         | Required              | Bytes in each opcode: 1 or 2              |
| `maxFrameLength` | 64 KiB, or what fits  | Largest frame after its length            |
| `maxCumulation`  | 1 MiB, or two frames  | Undecoded bytes held for one connection   |
| `endian`         | `'big'`               | Byte order of the length and every number |
| `role`           | `'server'`            | Which end this is                         |
| `compression`    | Off                   | Threshold Zstd compression settings       |
| `invalid`        | `{ action: 'close' }` | How invalid framed packets are handled    |

Pass `compression` to compress large binary frames with Zstd while smaller packets skip compression with zero extra overhead.

```ts twoslash
import { BinaryProtocol } from '@netifyjs/protocol'

const protocol = BinaryProtocol.of({
  length: 2,
  opcode: 1,
  compression: {
    threshold: 1024,
    maxDecompressedBytes: 64 * 1024,
    maxCompressionRatio: 100,
    level: 3,
  },
})
```

| Compression option     | Default          | What it sets                                           |
| ---------------------- | ---------------- | ------------------------------------------------------ |
| `threshold`            | `1024`           | Minimum uncompressed payload size in bytes to compress |
| `maxDecompressedBytes` | `maxFrameLength` | Largest decompressed payload allowed                   |
| `maxCompressionRatio`  | `100`            | Maximum decompressed-to-compressed ratio allowed       |
| `level`                | Zstd default     | Zstd effort level, `1` to `22`                         |

A request and its reply can share an opcode. Pass the end that sends each one.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Join extends Packet.of({ room: Field.uint16() }) {}
class Joined extends Packet.of({ seat: Field.uint8() }) {}
// ---cut---
import { BinaryProtocol } from '@netifyjs/protocol'

BinaryProtocol.of({ length: 2, opcode: 1 })
  .add<Join>(1, Join, 'client')
  .add<Joined>(1, Joined, 'server')
```

Binary packets skip the socket's queue and go straight into its outbound buffer.

## JSON

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}
// ---cut---
import { JsonProtocol } from '@netifyjs/protocol'

const protocol = JsonProtocol.of().add<Chat>('chat', Chat)
```

```json
{ "type": "chat", "room": 7, "text": "hi" }
```

| Option           | Default               | What it sets                                      |
| ---------------- | --------------------- | ------------------------------------------------- |
| `delimiter`      | `'line'`              | `'line'` or `'null'`                              |
| `key`            | `'type'`              | The key naming each packet                        |
| `maxFrameLength` | 64 KiB                | Largest packet before its delimiter               |
| `role`           | `'server'`            | Which end this is                                 |
| `unknownFields`  | `'reject'`            | `'reject'` or `'strip'` for undeclared properties |
| `invalid`        | `{ action: 'close' }` | How invalid framed packets are handled            |

64 bit numbers are decimal strings, bytes are base64 and an optional field that's `null` is left out. Missing fields and wrong types close the connection unless `invalid` says otherwise. Set `unknownFields: 'strip'` to ignore extra keys from newer clients instead of rejecting them. Blank lines and `\r\n` are fine.

## XML

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}
// ---cut---
import { XmlProtocol } from '@netifyjs/protocol'

const protocol = XmlProtocol.of().add<Chat>('chat', Chat)
```

```xml
<chat><room>7</room><text>hi</text></chat>
```

Each field is an element. A list or tuple holds one `<item>` per value. A map holds one `<item>` per entry, with the key and value as two `<item>`s inside. A union wraps its value in `<_0>`, `<_1>` and so on, naming the member. An optional field that's `null` is left out. A null inside a list, tuple, map or default is written as `<item nil="true"></item>`, so it isn't lost. Clients on 1.4.1 or older refuse that marker, so upgrade them first if you send such nulls. Documents end with a null byte on streams, or a newline with `delimiter: 'line'`.

On Bun, documents go through Bun's built-in XML 1.0 parser (Bun 1.4 or later). On Node.js, install `@eksml/xml` and Netify loads it automatically with the same checks. A declaration, comments, CDATA, whitespace between elements and numeric references like `&#233;` are fine. A `DOCTYPE`, any attribute besides `nil`, a second root or anything malformed closes the connection. Text XML 1.0 can't carry throws on the way out.

## MessagePack

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}
// ---cut---
import { MessagePackProtocol } from '@netifyjs/protocol'

const protocol = MessagePackProtocol.of({ length: 4 }).add<Chat>('chat', Chat)
```

Each packet is a map with the same keys as JSON, after a 1, 2 or 4 byte length. 64 bit numbers stay bigints and bytes stay bytes. Extensions are refused, timestamps included, and lists and maps nest at most 256 deep.

It takes `length`, `maxFrameLength`, `endian`, `key`, `role`, `unknownFields` (`'reject'` or `'strip'`) and `invalid`.

## WebSocket

Every format has `websocket()` beside `codec()`, for channels from `WebSocketBootstrap`.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}
// ---cut---
import { WebSocketBootstrap, type WebSocketChannel } from '@netifyjs/netify'
import {
  JsonProtocol,
  PacketDispatcher,
  type TextFrameCodec,
} from '@netifyjs/protocol'

const protocol = JsonProtocol.of().add<Chat>('chat', Chat)
const dispatcher = PacketDispatcher.of()

await new WebSocketBootstrap()
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline
      .addLast<TextFrameCodec>('game', protocol.websocket())
      .addLast<PacketDispatcher>('rooms', dispatcher)
  })
  .bind({ port: 7000 })
```

| Format      | Message                                        |
| ----------- | ---------------------------------------------- |
| Binary      | Binary, holding whole frames with their length |
| JSON, XML   | Text, one packet without its delimiter         |
| MessagePack | Binary, one packet without its length          |

Fragmented messages are joined up to `maxFrameLength`. A browser talks to the JSON one with `socket.send(JSON.stringify({ type: 'chat', room: 7, text: 'hi' }))`.

## Groups

`protocol.group<U>()` encodes a packet once and sends it to every member, on any mix of TCP and WebSocket.

```ts twoslash
import { Field, Packet, JsonProtocol, type Session } from '@netifyjs/protocol'
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}
const protocol = JsonProtocol.of().add<Chat>('chat', Chat)
declare const session: Session<string>
// ---cut---
const room = protocol.group<string>()

room.add(session)
room.send(Chat.of({ room: 7, text: 'hi all' }), session)
```

The second argument leaves one member out. Use `room.sendWhere(packet, predicate)` to encode once and send to a subset of members. Members leave on their own when they disconnect.

## Next

- [Packets](/protocols/packets): fields, limits and checks
- [Your own protocol](/protocols/custom): a wire format none of these cover
