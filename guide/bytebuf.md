---
title: ByteBuf
description: "ByteBuf is Netify's byte buffer, with reader and writer indexes, pooled frames, and bit packing for compact game state."
---

# ByteBuf

Bytes move through Netify in a `ByteBuf`. TCP reads arrive as one, decoders read messages out of them and encoders write messages into them. Knowing how it works lets you handle your own binary formats, hold on to a frame safely and squeeze game state into very few bytes.

```ts twoslash
import { ByteBuf } from '@netifyjs/netify'

const out = ByteBuf.allocate()
  .writeUint8(1)
  .writeUint16(0)
  .writeUint32(42)
  .writeFloat32(103.5)

out.setUint16(1, out.readableBytes - 3)

const kind = out.readUint8()
const length = out.readUint16()
const id = out.readUint32()
console.log(kind, length, id, out.readFloat32())
```

A buffer tracks two positions. Writes go in at `writerIndex`, reads come out from `readerIndex`, and each call moves its own index forward. Anything between the two hasn't been read yet.

```text
      already read       readable          writable
  ├──────────────────┼───────────────┼─────────────────┤
  0             readerIndex     writerIndex        capacity
```

Write methods return the buffer so you can chain them. A new buffer starts at 256 bytes and grows as needed.

`setUint16`, like the other `set` and `get` methods, takes an index and leaves both positions alone. The example writes a zero as a placeholder, writes the message, then goes back and sets the real length. Most length headers get built that way.

Every number type from `Int8` to `Float64` has the same four methods, with `bigint` for the 64-bit ones. Anything longer than a byte is big endian, as network protocols usually are, and passing `'little'` as the last argument flips it. The [reference](/reference/api#bytebuf) lists them all.

For bytes you already have, `ByteBuf.wrap(bytes)` wraps a `Uint8Array` without copying it and `ByteBuf.fromString(text)` encodes text as UTF-8. A wrapped buffer shares memory with its array. Change one and the other changes too.

## Varints

Ids, counts and lengths are usually small, and a varint stores them in as few bytes as they need: one byte up to 127, two up to 16383.

```ts twoslash
import { ByteBuf } from '@netifyjs/netify'

const buffer = ByteBuf.allocate().writeVarUint(300).writeVarInt(-2)

console.log(buffer.readableBytes, buffer.readVarUint(), buffer.readVarInt())
```

`writeVarUint` is for values that are never negative. `writeVarInt` zigzag encodes first so small negative numbers stay small (-1 still fits in one byte).

`readVarUint` gives up after 8 bytes, so a client can't stall a decoder with a varint that never ends. Past `Number.MAX_SAFE_INTEGER` it throws `Varint is too large`.

## Strings

`readString` needs to know how many bytes to read. Usually you send that length right before the string.

```ts twoslash
import { ByteBuf } from '@netifyjs/netify'

const name = 'Zoë'
const bytes = new TextEncoder().encode(name)

const out = ByteBuf.allocate().writeVarUint(bytes.length).writeBytes(bytes)

console.log(out.readString(out.readVarUint()))
```

Send the length in bytes, which can differ from the string's `length`. `Zoë` is three characters but four bytes. And because `writeString` returns the byte count where other writes return the buffer, it has to come last in a chain.

## Sharing memory

Some methods give you a view over the same bytes and others give you a copy. It starts to matter once you keep a buffer after the handler that received it has returned.

| Method               | Gives you    | Shares memory |
| -------------------- | ------------ | ------------- |
| `readSlice(size)`    | `ByteBuf`    | Yes           |
| `slice(index, size)` | `ByteBuf`    | Yes           |
| `duplicate()`        | `ByteBuf`    | Yes           |
| `toUint8Array()`     | `Uint8Array` | Yes           |
| `readBytes(size)`    | `Uint8Array` | No            |
| `copy()`             | `ByteBuf`    | No            |

Frame decoders hand out frames made with `readSlice` to save a copy per message. A view is fine while you only read the frame inside `channelRead`, but `copy()` it if you want to store it. `toUint8Array` hands the readable bytes to an API that wants an array. Don't hold on to the result.

When a buffer grows it moves to a new array and stops sharing memory with anything. If you know how much you're about to write, `ensureWritable(size)` grows it once up front.

## Pooled frames

At tens of thousands of messages a second, a new object per message gives the garbage collector a lot to clean up. The frame decoders keep a pool of `ByteBuf` frames and reuse them, and a frame goes back to the pool as soon as your `channelRead` returns. The native WebSocket server does the same with each channel's binary frames (there the object to hold on to is `frame.content`).

Most handlers never notice. Reading the frame and returning is safe, and so is writing the frame on, because the outbound buffer copies the bytes if they're still waiting when the read ends. A queued write never points at a reused object.

Keeping a frame after `channelRead` returns needs care, and so does reading it after an `await`. An async handler returns at its first `await`, and that's when the frame goes back to the pool. Read what you need before the `await`, or call `retain()` to hold on to the frame and `release()` when you're done.

```ts twoslash
import {
  ByteBuf,
  InboundHandlerAdapter,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Sends a batch of frames back once a read ends
 * @class
 */
export class Batcher extends InboundHandlerAdapter<unknown> {
  /**
   * Frames held until the read ends
   */
  private readonly frames: ByteBuf[]

  /**
   * Starts with no frames
   */
  public constructor() {
    super()

    this.frames = []
  }

  /**
   * Keeps the frame
   * @param context where this handler sits
   * @param message what came in
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof ByteBuf)) return

    this.frames.push(message.retain())
  }

  /**
   * Writes the frames back and lets them go
   * @param context where this handler sits
   */
  public override channelReadComplete(context: HandlerContext): void {
    for (const frame of this.frames) {
      context.write(frame.copy())
      frame.release()
    }

    this.frames.length = 0
    context.flush()
  }
}
```

Without `retain()`, a frame you kept gets reused and ends up holding another message's bytes. Forgetting `release()` is much less harmful: the frame never goes back to the pool and the garbage collector cleans it up as usual.

Buffers from `allocate` or `wrap` are never pooled, and on those `retain` and `release` only change a count. Pass `pooled: false` to turn pooling off for a decoder.

::: tip Debugging
Set `NETIFY_DEBUG_FRAMES=1` in development. Using a frame after the decoder has taken it back then throws `Frame was released`. A handler quietly reading another message's bytes is much harder to track down.
:::

## Packing bits

Game state is full of fields smaller than a byte. A flag needs one bit, and ten bits are plenty for a heading. These classes pack them:

- `BitWriter` packs fields of 1 to 32 bits into a `ByteBuf`.
- `BitReader` reads them back in the same order.
- `Quantizer` maps a float in a known range onto an integer with a set number of bits, clamping anything outside the range.

This player update uses all three. After the varint id come 20 bits per position axis, 10 for the heading and one per flag, 9 bytes on top of the id in total.

```ts twoslash
import { BitReader, BitWriter, ByteBuf, Quantizer } from '@netifyjs/netify'

/**
 * One player's state
 */
export type Player = {
  /**
   * The player id
   */
  readonly id: number
  /**
   * Position across
   */
  readonly x: number
  /**
   * Position up
   */
  readonly y: number
  /**
   * Position along
   */
  readonly z: number
  /**
   * Heading in radians
   */
  readonly heading: number
  /**
   * Whether the player is crouching
   */
  readonly crouching: boolean
  /**
   * Whether the player is firing
   */
  readonly firing: boolean
}

/**
 * Packs players into a few bytes
 * @class
 */
export class PlayerCodec {
  /**
   * Positions to about 4 mm
   */
  private readonly position: Quantizer

  /**
   * Headings to about a third of a degree
   */
  private readonly heading: Quantizer

  /**
   * Sets up the ranges
   */
  public constructor() {
    this.position = new Quantizer({ min: -2048, max: 2048, bits: 20 })
    this.heading = new Quantizer({ min: -Math.PI, max: Math.PI, bits: 10 })
  }

  /**
   * Writes a player
   * @param out where it's written
   * @param player who to write
   */
  public encode(out: ByteBuf, player: Player): void {
    out.writeVarUint(player.id)

    new BitWriter(out)
      .write(this.position.encode(player.x), this.position.bits)
      .write(this.position.encode(player.y), this.position.bits)
      .write(this.position.encode(player.z), this.position.bits)
      .write(this.heading.encode(player.heading), this.heading.bits)
      .writeBoolean(player.crouching)
      .writeBoolean(player.firing)
      .finish()
  }

  /**
   * Reads a player
   * @param input where it's read from
   */
  public decode(input: ByteBuf): Player {
    const id = input.readVarUint()

    const reader = new BitReader(input)
    return {
      id,
      x: this.position.decode(reader.read(this.position.bits)),
      y: this.position.decode(reader.read(this.position.bits)),
      z: this.position.decode(reader.read(this.position.bits)),
      heading: this.heading.decode(reader.read(this.heading.bits)),
      crouching: reader.readBoolean(),
      firing: reader.readBoolean(),
    }
  }
}
```

Don't forget `finish()`, or up to seven trailing bits never reach the buffer. A quantizer's `precision` is the gap between neighbouring values, about 4 mm here if the units are metres. As four `Float32`s and a byte of flags, the same player would take 17 bytes plus the id.

## Next

- [Codecs](/guide/codecs), where these reads and writes become encoders and decoders
- Fitting an encoder like this into a [tick loop](/scaling/games)
