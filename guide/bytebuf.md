---
title: ByteBuf
description: "ByteBuf is Netify's byte buffer, with reader and writer indexes, pooled frames, and bit packing for compact game state."
---

# ByteBuf

Bytes move through Netify in a `ByteBuf`. TCP reads arrive as one, and codecs read and write them.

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

Writes go in at `writerIndex` and reads come out from `readerIndex`. Each call moves its own index forward.

```text
      already read       readable          writable
  ├──────────────────┼───────────────┼─────────────────┤
  0             readerIndex     writerIndex        capacity
```

Write methods return the buffer for chaining. A new buffer starts at 256 bytes and grows as needed.

`set` and `get` methods take an index and leave both positions alone. The example writes a placeholder length and sets the real one at the end.

Every number type from `Int8` to `Float64` has the same four methods, with `bigint` for the 64-bit ones. Multi-byte values are big endian, and `'little'` as the last argument flips that. The [reference](/reference/api#bytebuf) lists them all.

`ByteBuf.wrap(bytes)` wraps a `Uint8Array` without copying, and the two share memory. `ByteBuf.fromString(text)` encodes text as UTF-8.

## Varints

A varint takes one byte up to 127 and two up to 16383.

```ts twoslash
import { ByteBuf } from '@netifyjs/netify'

const buffer = ByteBuf.allocate().writeVarUint(300).writeVarInt(-2)

console.log(buffer.readableBytes, buffer.readVarUint(), buffer.readVarInt())
```

`writeVarUint` is for values that are never negative. `writeVarInt` zigzag encodes, so -1 still fits in one byte.

`readVarUint` gives up after 8 bytes. Past `Number.MAX_SAFE_INTEGER` it throws `Varint is too large`.

## Strings

`readString` needs a byte count, usually sent right before the string.

```ts twoslash
import { ByteBuf } from '@netifyjs/netify'

const name = 'Zoë'
const bytes = new TextEncoder().encode(name)

const out = ByteBuf.allocate().writeVarUint(bytes.length).writeBytes(bytes)

console.log(out.readString(out.readVarUint()))
```

Send the length in bytes. `Zoë` is three characters but four bytes. `writeString` returns the byte count instead of the buffer, so it has to come last in a chain.

## Sharing memory

Some methods give you a view and others a copy. It matters once you keep a buffer after your handler returns.

| Method               | Gives you    | Shares memory |
| -------------------- | ------------ | ------------- |
| `readSlice(size)`    | `ByteBuf`    | Yes           |
| `slice(index, size)` | `ByteBuf`    | Yes           |
| `duplicate()`        | `ByteBuf`    | Yes           |
| `toUint8Array()`     | `Uint8Array` | Yes           |
| `readBytes(size)`    | `Uint8Array` | No            |
| `copy()`             | `ByteBuf`    | No            |

Frame decoders hand out `readSlice` views. `copy()` a frame to store it. Don't hold on to the result of `toUint8Array`.

A buffer that grows moves to a new array and stops sharing memory. `ensureWritable(size)` grows it once up front.

## Pooled frames

The frame decoders reuse `ByteBuf` frames from a pool. A frame goes back when your `channelRead` returns. The native WebSocket server does the same with binary frames, where the object to hold on to is `frame.content`.

Reading the frame and returning is safe. So is writing it on, since the outbound buffer copies it if it's still waiting when the read ends.

An async handler returns at its first `await`, and the frame goes back then. Read what you need before the `await`, or call `retain()` and `release()` when you're done.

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

Without `retain()`, a kept frame gets reused and holds another message's bytes. Forgetting `release()` only means the garbage collector gets the frame instead of the pool.

Buffers from `allocate` or `wrap` are never pooled. Pass `pooled: false` to turn pooling off for a decoder.

::: tip Debugging
Set `NETIFY_DEBUG_FRAMES=1` in development. Using a frame after the decoder has taken it back then throws `Frame was released`.
:::

## Packing bits

| Class       | What it does                                                           |
| ----------- | ---------------------------------------------------------------------- |
| `BitWriter` | Packs fields of 1 to 32 bits into a `ByteBuf`                          |
| `BitReader` | Reads them back in the same order                                      |
| `Quantizer` | Maps a float in a range onto an integer of set bits, clamping outliers |

This player takes 20 bits per axis, 10 for the heading and one per flag, 9 bytes after the varint id.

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

Call `finish()`, or up to seven trailing bits never reach the buffer. A quantizer's `precision` is the gap between neighbouring values, about 4 mm here in metres. As four `Float32`s and a byte of flags, the same player takes 17 bytes plus the id.

## Next

- [Codecs](/guide/codecs), where these reads and writes become encoders and decoders
- Fitting an encoder like this into a [tick loop](/scaling/games)
