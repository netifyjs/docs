---
title: Codecs and framing
description: 'Turn bytes into messages with length field, line, delimiter and fixed length decoders, then write your own encoders and decoders.'
---

# Codecs

A codec turns bytes into messages on the way in and back into bytes on the way out.

TCP has no message boundaries. Framing finds where each message starts and ends. Binary protocols usually put a length prefix on every message.

```ts twoslash
import {
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  type Channel,
} from '@netifyjs/netify'

/**
 * Adds two byte length framing
 * @param channel the new connection
 */
export function useFrames(channel: Channel): void {
  channel.pipeline
    .addLast<LengthFieldBasedFrameDecoder>(
      'framer',
      new LengthFieldBasedFrameDecoder({
        maxFrameLength: 4096,
        lengthFieldLength: 2,
        initialBytesToStrip: 2,
      }),
    )
    .addLast<LengthFieldPrepender>(
      'prepender',
      new LengthFieldPrepender({ lengthFieldLength: 2 }),
    )
}
```

The framer waits for a whole frame, strips the length and passes the body on as a `ByteBuf`. The prepender adds a length to each `ByteBuf` or `Uint8Array` you write.

Codecs are [handlers](/guide/handlers) with per-connection state. Create them in the setup function.

## Framing

`LengthFieldBasedFrameDecoder` fits most binary protocols:

| Wire format                                | Options                                                              |
| ------------------------------------------ | -------------------------------------------------------------------- |
| `[length u16][body]`, pass on the body     | `lengthFieldLength: 2, initialBytesToStrip: 2`                       |
| `[length u16][body]`, keep the length      | `lengthFieldLength: 2`                                               |
| `[type u8][length u16][body]`              | `lengthFieldOffset: 1, lengthFieldLength: 2`                         |
| `[length u32][body]`, length counts itself | `lengthFieldLength: 4, lengthAdjustment: -4, initialBytesToStrip: 4` |

Set `maxFrameLength` to your largest message. Anything bigger raises a `DecoderError` with `Frame is too large` and the connection closes.

Frames are [pooled](/guide/bytebuf#pooled-frames) and go back when `channelRead` returns. Call `retain()` to keep one for later or read it after an `await`.

Other framers:

| Decoder                      | Splits on                        |
| ---------------------------- | -------------------------------- |
| `LineBasedFrameDecoder`      | Line endings                     |
| `DelimiterBasedFrameDecoder` | Delimiter bytes you choose       |
| `FixedLengthFrameDecoder`    | One fixed size for every message |

`DelimiterBasedFrameDecoder` throws if one delimiter appears inside another, like `abc` and `b`. The [options reference](/reference/options#codecs) lists every setting.

## Strings

```ts twoslash
import {
  LineBasedFrameDecoder,
  StringDecoder,
  StringEncoder,
  type Channel,
} from '@netifyjs/netify'

/**
 * Adds a text line protocol
 * @param channel the new connection
 */
export function useLines(channel: Channel): void {
  channel.pipeline
    .addLast<LineBasedFrameDecoder>(
      'framer',
      new LineBasedFrameDecoder({ maxLength: 1024 }),
    )
    .addLast<StringDecoder>('decoder', new StringDecoder())
    .addLast<StringEncoder>('encoder', new StringEncoder())
}
```

Without the framer, `StringDecoder` gets raw chunks that can split a line or a multi-byte character. `StringEncoder` doesn't add a line ending. Put the `\n` in yourself.

## Binary messages

`BinaryCodec` turns whole frames into messages with two functions you write.

```ts twoslash
import {
  BinaryCodec,
  ByteBuf,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  type Channel,
} from '@netifyjs/netify'

/**
 * A movement update
 */
export type Move = {
  /**
   * The player id
   */
  readonly id: number
  /**
   * Position across
   */
  readonly x: number
  /**
   * Position along
   */
  readonly z: number
}

/**
 * Checks for a move
 * @param message what came in
 */
export function isMove(message: unknown): message is Move {
  return typeof message === 'object' && message !== null && 'id' in message
}

/**
 * The move codec
 */
export const codec: BinaryCodec<Move> = new BinaryCodec<Move>({
  /**
   * Writes the move
   * @param move what the player did
   */
  encode: (move: Move): Uint8Array =>
    ByteBuf.allocate(12)
      .writeUint32(move.id)
      .writeFloat32(move.x)
      .writeFloat32(move.z)
      .toUint8Array(),
  /**
   * Reads the move
   * @param bytes one whole frame
   */
  decode: (bytes: Uint8Array): Move => {
    const input = ByteBuf.wrap(bytes)

    return {
      id: input.readUint32(),
      x: input.readFloat32(),
      z: input.readFloat32(),
    }
  },
  /**
   * Takes moves
   */
  accepts: isMove,
})

/**
 * Adds framing and the move codec
 * @param channel the new connection
 */
export function useMoves(channel: Channel): void {
  channel.pipeline
    .addLast<LengthFieldBasedFrameDecoder>(
      'framer',
      new LengthFieldBasedFrameDecoder({
        maxFrameLength: 4096,
        lengthFieldLength: 2,
        initialBytesToStrip: 2,
      }),
    )
    .addLast<LengthFieldPrepender>(
      'prepender',
      new LengthFieldPrepender({ lengthFieldLength: 2 }),
    )
    .addLast<BinaryCodec<Move>>('codec', codec)
}
```

A `BinaryCodec` keeps no state. One instance can serve every channel. Handlers after it read and write `Move` objects. The prepender has to be added before the codec, or frames go out with no length.

The array passed to `decode` is a view of a pooled frame. Copy it to keep the bytes after `decode` returns.

For JSON on the wire, see [Send JSON messages](/recipes/json).

### Protocol Buffers and MessagePack

`ProtobufCodec` and `MessagePackCodec` are `BinaryCodec`s for protobufjs and msgpackr. Install the library you use yourself.

```ts twoslash
declare class Packr {
  public constructor(options: { useRecords: boolean })
  public pack(value: unknown): Uint8Array
  public unpack(bytes: Uint8Array): unknown
}
// ---cut---
import { MessagePackCodec, type Channel } from '@netifyjs/netify'

/**
 * A chat message
 */
export type Chat = {
  /**
   * What they said
   */
  readonly text: string
}

/**
 * Checks for a chat message
 * @param message what came in
 */
export function isChat(message: unknown): message is Chat {
  return typeof message === 'object' && message !== null && 'text' in message
}

/**
 * Adds MessagePack after the framer
 * @param channel the new connection
 */
export function usePack(channel: Channel): void {
  channel.pipeline.addLast<MessagePackCodec<Chat>>(
    'codec',
    new MessagePackCodec<Chat>(new Packr({ useRecords: true }), isChat),
  )
}
```

`ProtobufCodec` takes a protobufjs `Type`, or a class generated by `pbjs`, and a guard.

### Binary against JSON

For small messages, binary barely saves CPU. In the codec benchmark a five field move took about 255 ns round trip with Bun's JSON and 291 ns with a `ByteBuf` codec.

Binary is smaller, 17 bytes against 45. Move your most frequent messages to a packed format once bandwidth matters. [Packing bits](/guide/bytebuf#packing-bits) shrinks them further, and the full numbers are on the [performance page](/scaling/performance).

## Writing a decoder

`ByteToMessageDecoder` buffers incoming bytes and calls your `decode` with everything it has so far.

::: code-group

```ts twoslash [src/codec/packet/index.ts]
import {
  ByteBuf,
  ByteToMessageDecoder,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * One frame off the wire
 */
export type Packet = {
  /**
   * The packet type
   */
  readonly type: number
  /**
   * The body
   */
  readonly body: ByteBuf
}

/**
 * Reads packets from the stream
 * @class
 */
export class PacketDecoder extends ByteToMessageDecoder<Packet> {
  /**
   * Buffers at most 64 KiB
   */
  public constructor() {
    super({ maxCumulation: 64 * 1024 })
  }

  /**
   * Reads every whole packet
   * @param context where this handler sits
   * @param input bytes read so far
   * @param out gets each packet
   */
  protected decode(
    context: HandlerContext,
    input: ByteBuf,
    out: Packet[],
  ): void {
    while (input.isReadable(3)) {
      const length = input.getUint16(input.readerIndex + 1)
      if (!input.isReadable(3 + length)) return

      const type = input.readUint8()
      input.skipBytes(2)
      out.push({ type, body: input.readSlice(length) })
    }
  }
}
```

:::

`getUint16` peeks at the length without moving the reader index. While the frame is incomplete, `decode` returns without reading and runs again when more bytes arrive.

A decoder that pushes a message without reading any bytes throws `Decoder did not read`. Anything `decode` throws reaches `exceptionCaught` as a `DecoderError` and the connection closes.

If a later handler pauses reads, messages already decoded from the same chunk wait and go on in order once reads resume.

Set `maxCumulation` on anything public, or a client can trickle in a huge body up to the 16 MiB default. The ceiling is 64 MiB, and a frame limit above that throws. Without it, the frame decoders raise the default to fit `maxFrameLength`. There are other [safety limits](/scaling/safety) worth setting too.

## Writing an encoder

`MessageToByteEncoder` encodes messages that pass `accepts` and lets the rest through. Several can sit side by side.

```ts twoslash
import {
  ByteBuf,
  MessageToByteEncoder,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * A chat message
 */
export type Chat = {
  /**
   * Who sent it
   */
  readonly from: number
  /**
   * What they said
   */
  readonly text: string
}

/**
 * Writes chat messages
 * @class
 */
export class ChatEncoder extends MessageToByteEncoder<Chat> {
  /**
   * Takes chat messages
   * @param message what came in
   */
  protected accepts(message: unknown): message is Chat {
    return typeof message === 'object' && message !== null && 'text' in message
  }

  /**
   * Writes the sender and the text
   * @param context where this handler sits
   * @param message what came in
   */
  protected encode(context: HandlerContext, message: Chat): ByteBuf {
    const out = ByteBuf.allocate().writeVarUint(message.from)

    out.writeString(message.text)
    return out
  }
}
```

Errors from `encode` reach `exceptionCaught` as an `EncoderError`, and errors from `decode` as a `DecoderError`. Both keep your original error as `cause`.

### Encoding in place

An encoder can write straight into the outbound buffer. `measure` returns the most bytes a message can take, and `encodeInto` writes it at `offset` and returns how many it used.

```ts twoslash
import {
  ByteBuf,
  MessageToByteEncoder,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * One server tick
 */
export type Tick = {
  /**
   * Which tick it is
   */
  readonly tick: number
}

/**
 * Writes ticks with a two byte length in front
 * @class
 */
export class TickEncoder extends MessageToByteEncoder<Tick> {
  /**
   * Takes ticks
   * @param message what came in
   */
  protected accepts(message: unknown): message is Tick {
    return typeof message === 'object' && message !== null && 'tick' in message
  }

  /**
   * Builds the frame in a buffer of its own
   * @param context where this handler sits
   * @param message the tick
   */
  protected encode(context: HandlerContext, message: Tick): ByteBuf {
    return ByteBuf.allocate(6).writeUint16(4).writeUint32(message.tick)
  }

  /**
   * Every tick takes six bytes
   */
  protected override measure(): number {
    return 6
  }

  /**
   * Writes the frame where the channel made room
   * @param message the tick
   * @param target the outbound bytes
   * @param offset where the frame starts
   */
  protected override encodeInto(
    message: Tick,
    target: Uint8Array,
    offset: number,
  ): number {
    const view = new DataView(target.buffer, target.byteOffset)
    view.setUint16(offset, 4)
    view.setUint32(offset + 2, message.tick)

    return 6
  }
}
```

`encodeInto` only runs when no outbound handler sits between the encoder and the head, which `context.writesToSocket` tells you. Otherwise, or when `measure` returns -1 or the channel can't make room, it falls back to `encode`. TCP channels make room for up to 4 KiB at a time and take back what an overestimate leaves unused. `StringEncoder` and `LengthFieldPrepender` work this way.

`MessageToMessageDecoder` and `MessageToMessageEncoder` work on whole messages. They cover what `BinaryCodec` can't, like a frame that decodes to several messages or none.

## Next

- [Send JSON messages](/recipes/json) with a JSON codec
- [ByteBuf](/guide/bytebuf), for reading and writing bytes in more depth
