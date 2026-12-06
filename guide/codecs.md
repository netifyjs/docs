---
title: Codecs and framing
description: 'Turn bytes into messages with length field, line, delimiter and fixed length decoders, then write your own encoders and decoders.'
---

# Codecs

A codec turns bytes into messages on the way in and messages back into bytes on the way out. Put the right ones in front of your handler and it only ever sees whole messages.

TCP has no message boundaries. One read can hold half a message, or three and the start of a fourth. The first job is framing: working out where each message starts and ends. Binary protocols usually put a length prefix on every message.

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

The framer reads the two byte length and waits for the whole frame, then strips the length and passes the body on as a `ByteBuf`. For each `ByteBuf` or `Uint8Array` you write, the prepender does the reverse. Handlers after these two get one whole message per `channelRead`.

Codecs are ordinary [handlers](/guide/handlers) keeping state for one connection, so create them in the setup function to give every channel its own.

## Framing

`LengthFieldBasedFrameDecoder` fits most binary protocols, including ones with a header before the length. Some common layouts:

| Wire format                                | Options                                                              |
| ------------------------------------------ | -------------------------------------------------------------------- |
| `[length u16][body]`, pass on the body     | `lengthFieldLength: 2, initialBytesToStrip: 2`                       |
| `[length u16][body]`, keep the length      | `lengthFieldLength: 2`                                               |
| `[type u8][length u16][body]`              | `lengthFieldOffset: 1, lengthFieldLength: 2`                         |
| `[length u32][body]`, length counts itself | `lengthFieldLength: 4, lengthAdjustment: -4, initialBytesToStrip: 4` |

Set `maxFrameLength` to the largest message you actually send. Anything bigger raises a `DecoderError` with `Frame is too large`, which reaches `exceptionCaught` before the connection closes.

Frames are [pooled](/guide/bytebuf#pooled-frames) and go back as soon as your `channelRead` returns. Reading one and returning is always safe, but call `retain()` first if you want to keep the frame for later or read it after an `await`.

For protocols that split messages some other way:

| Decoder                      | Splits on                        |
| ---------------------------- | -------------------------------- |
| `LineBasedFrameDecoder`      | Line endings                     |
| `DelimiterBasedFrameDecoder` | Delimiter bytes you choose       |
| `FixedLengthFrameDecoder`    | One fixed size for every message |

`DelimiterBasedFrameDecoder` throws if one delimiter appears inside another, like `abc` and `b`. Which one matched would otherwise depend on how the bytes happened to arrive. The [options reference](/reference/options#codecs) lists every setting.

## Strings

A line protocol needs a framer plus a string decoder and encoder.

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

Without the framer, `StringDecoder` would decode raw socket chunks, and those can end in the middle of a line or even halfway through a multi-byte character. `StringEncoder` doesn't add a line ending. Put the `\n` in the strings you write.

## Binary messages

Once frames arrive whole, `BinaryCodec` turns them into messages using two functions you write. It's the quickest way to get your own format on the wire.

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

One `BinaryCodec` instance can serve every channel, since it keeps no state. A handler after it reads `Move` objects and writes them with `context.writeAndFlush(move)`. Going out, `codec` encodes the move and then `prepender` adds the length, but only because the prepender was added first. Swap them and the client gets frames with no length.

The array passed to `decode` is a view of a pooled frame. Copy it if you need the bytes after `decode` returns.

For JSON on the wire, see [Send JSON messages](/recipes/json).

### Protocol Buffers and MessagePack

`ProtobufCodec` and `MessagePackCodec` are `BinaryCodec`s set up for protobufjs and msgpackr. Netify doesn't depend on either library, so add the one you use to your project.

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

`ProtobufCodec` takes a protobufjs `Type` (or a class generated by `pbjs`) and the same kind of guard.

### Binary against JSON

For small messages, binary saves less CPU time than you might expect. In the Netify codec benchmark, a five field move message made a round trip through a channel in about 255 ns with Bun's JSON. A hand-written `ByteBuf` codec took about 291 ns.

Binary wins on size. The `ByteBuf` encoding is 17 bytes against 45 for the JSON, and a server sending every position to every player 20 times a second pays that difference over and over. Start with whatever's easiest and move your most frequent messages to a packed format once bandwidth matters. [Packing bits](/guide/bytebuf#packing-bits) gets them smaller still, and the full numbers are on the [performance page](/scaling/performance).

## Writing a decoder

When none of the framers fit your protocol, extend `ByteToMessageDecoder`. It buffers incoming bytes and calls your `decode` with everything it has so far.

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

Each frame here is a type byte, a two byte length and the body. `getUint16` peeks at the length without moving the reader index. While the frame is incomplete the decoder returns without reading anything, and `decode` runs again when more bytes arrive.

A decoder that pushes a message without consuming any bytes would loop forever. The base class throws `Decoder did not read` instead. Anything `decode` throws reaches `exceptionCaught` as a `DecoderError` and the connection closes.

If a handler after the decoder pauses reads, the decoder stops handing on messages. Ones it already decoded from the same chunk wait, then go on in order once reads resume.

Set `maxCumulation` on anything that faces the internet. Otherwise a client can promise a huge body and trickle the bytes in while the decoder keeps buffering, up to the 16 MiB default. The ceiling is 64 MiB, and a frame limit above that throws. Leave it out and the frame decoders raise the default to fit `maxFrameLength`. There are other [safety limits](/scaling/safety) worth setting as well.

## Writing an encoder

On the outbound side there's `MessageToByteEncoder`. Several encoders can sit side by side, because its `accepts` guard picks the messages it handles and lets everything else pass.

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

An encoder that knows how big a message will be can skip the `ByteBuf` and write straight into the channel's outbound buffer. Override `measure` to return the most bytes the message can take, and `encodeInto` to write it at `offset` and return how many bytes it used.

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

The base class only uses `encodeInto` when no outbound handler sits between the encoder and the head, which `context.writesToSocket` tells you. Anywhere else it falls back to `encode`, as it also does when `measure` returns -1 or the channel can't make room. TCP channels make room for up to 4 KiB at a time and take back whatever an overestimate left unused. `StringEncoder` and `LengthFieldPrepender` already work this way.

For messages that are already whole, like frames from a framer, there's `MessageToMessageDecoder` and `MessageToMessageEncoder`. They cover cases `BinaryCodec` can't, such as a frame that decodes to several messages or to none.

## Next

- [Send JSON messages](/recipes/json) with a JSON codec
- [ByteBuf](/guide/bytebuf), for reading and writing bytes in more depth
