---
title: Your own protocol
description: 'Write a wire protocol for Netify with Protocol, PacketCodec and FormatRegistry, then handle its packets with decorated methods on a PacketDispatcher.'
---

# Your own protocol

If your game speaks a format of its own, you can teach it to Netify and leave the clients alone. Here's a small chat protocol built with the parts from `@netifyjs/protocol`. Its frame is a two byte length, a one byte opcode and a UTF-8 body.

## What maps to what

| In your old server               | Here                                  |
| -------------------------------- | ------------------------------------- |
| A message struct or class        | A packet class                        |
| Its read and write functions     | A `PacketFormat`                      |
| The opcode table                 | A `FormatRegistry`                    |
| The loop that cuts up the stream | `decode` on a `PacketCodec`           |
| The switch over opcodes          | `@on` methods on a `PacketDispatcher` |
| Per connection state             | `session.user`                        |
| Connect and disconnect hooks     | `@when(Opened)` and `@when(Closed)`   |

## Packets

A packet is a plain class. It holds what was on the wire and nothing about how it got there.

```ts twoslash
/**
 * A client giving its name
 * @class
 */
class Login {
  /**
   * Name they asked for
   */
  public readonly name: string

  /**
   * @param name name they asked for
   */
  private constructor(name: string) {
    this.name = name
  }

  /**
   * A login under a name
   * @param name name they asked for
   */
  public static of(name: string): Login {
    return new Login(name)
  }
}
```

`Chat` is the same with a `text` field. The dispatcher finds handlers by class, which is why each kind of packet gets its own.

## Formats

A format reads one kind of packet and writes it back. `PacketFormat<P, R, W>` takes the packet type, what it reads from and what it writes to. Here both are a `ByteBuf` holding the body. The opcode rides along on the format, since the encoder needs it.

```ts twoslash
declare class Login {
  public readonly name: string
  private constructor()
  public static of(name: string): Login
}
// ---cut---
import { type ByteBuf } from '@netifyjs/netify'
import { type PacketFormat } from '@netifyjs/protocol'

/**
 * How a packet's body is read and written, with its opcode
 */
type ChatFormat = PacketFormat<object, ByteBuf, ByteBuf> & {
  /**
   * The byte that names the packet
   */
  readonly opcode: number
}

/**
 * Login on the wire
 * @class
 */
class LoginFormat implements ChatFormat {
  /**
   * The byte that names the packet
   */
  public readonly opcode: number = 1

  /**
   * Reads the name
   * @param reader the packet's body
   */
  public read(reader: ByteBuf): Login {
    return Login.of(reader.readString(reader.readableBytes))
  }

  /**
   * Writes the name
   * @param packet the login
   * @param writer the packet's body
   */
  public write(packet: Login, writer: ByteBuf): void {
    writer.writeString(packet.name)
  }
}
```

`ChatLineFormat` does the same for `Chat` under opcode 2.

## The protocol

`Protocol` is built once and shared by every connection. It has two jobs: hand out a codec per connection, and turn a packet into bytes. `FormatRegistry` keeps the formats twice, by wire key for reading and by packet class for writing.

```ts twoslash
import { type PacketCodec, type PacketFormat } from '@netifyjs/protocol'

declare class Login {
  public readonly name: string
  private constructor()
  public static of(name: string): Login
}
declare class Chat {
  public readonly text: string
  private constructor()
  public static of(text: string): Chat
}
type ChatFormat = PacketFormat<object, ByteBuf, ByteBuf> & {
  readonly opcode: number
}
declare class LoginFormat implements ChatFormat {
  public readonly opcode: number
  public read(reader: ByteBuf): Login
  public write(packet: Login, writer: ByteBuf): void
}
declare class ChatLineFormat implements ChatFormat {
  public readonly opcode: number
  public read(reader: ByteBuf): Chat
  public write(packet: Chat, writer: ByteBuf): void
}
declare class ChatCodec extends PacketCodec<object> {
  public constructor(protocol: ChatProtocol)
  protected decode(): void
}
// ---cut---
import { ByteBuf } from '@netifyjs/netify'
import { FormatRegistry, Protocol } from '@netifyjs/protocol'

/**
 * Frames of a two byte length, an opcode and a body
 * @class
 */
class ChatProtocol extends Protocol {
  /**
   * Every packet it knows
   */
  private readonly formats: FormatRegistry<number, ChatFormat>

  /**
   * Speaks for the server
   */
  public constructor() {
    super('server')

    this.formats = new FormatRegistry<number, ChatFormat>()
      .add(1, Login, new LoginFormat())
      .add(2, Chat, new ChatLineFormat())
  }

  /**
   * A decoder for one connection
   */
  public codec(): ChatCodec {
    return new ChatCodec(this)
  }

  /**
   * A packet from its opcode and body, or null
   * @param opcode the byte that names the packet
   * @param body everything after it
   */
  public read(opcode: number, body: ByteBuf): object | null {
    return this.formats.keyed(opcode)?.read(body) ?? null
  }

  /**
   * A packet as one frame, or null for anything else
   * @param packet what's being sent
   */
  public encode(packet: unknown): Uint8Array | null {
    if (typeof packet !== 'object' || packet === null) return null

    const format = this.formats.typed(packet)
    if (format === null) return null

    const frame = ByteBuf.allocate(64)
    frame.writeUint16(0).writeUint8(format.opcode)
    format.write(packet, frame)
    frame.setUint16(0, frame.readableBytes - 2)

    return frame.readBytes(frame.readableBytes)
  }
}
```

`encode` returns null for anything that isn't one of its packets. The codec lets those through untouched, which keeps a `ByteBuf` written by another handler working.

The `'server'` passed to `super` is the role. A protocol that reads different packets on each end takes the role in its constructor and registers the right formats for it. The ready-made ones do this with `SmartFoxPro.server()` and `SmartFoxPro.client()`.

### Writing straight to the socket

A protocol can skip the array `encode` returns for its busiest packets, like SmartFoxServer Pro does for raw extension replies. Override `straight()` to return a `DirectWriter`:

- `measure(packet)` says the most bytes a packet needs, or -1 to leave it to `encode`.
- `write(packet, target, offset)` writes the packet into `target` at `offset` and returns how many bytes it used, or -1.

```ts twoslash
declare class Chat {
  public readonly text: string
  private constructor()
  public static of(text: string): Chat
}
// ---cut---
import { type DirectWriter } from '@netifyjs/protocol'

/**
 * Writes chat lines without an array in between
 * @class
 */
class ChatWriter implements DirectWriter {
  /**
   * Turns text into UTF-8
   */
  private readonly encoder: TextEncoder

  /**
   * Starts with its own encoder
   */
  public constructor() {
    this.encoder = new TextEncoder()
  }

  /**
   * Header plus the worst case for the text
   * @param packet what's being sent
   */
  public measure(packet: unknown): number {
    if (!(packet instanceof Chat)) return -1

    return 3 + packet.text.length * 3
  }

  /**
   * Writes the header and the text
   * @param packet what's being sent
   * @param target bytes to write into
   * @param offset where the frame starts
   */
  public write(packet: unknown, target: Uint8Array, offset: number): number {
    if (!(packet instanceof Chat)) return -1

    const body = target.subarray(offset + 3, offset + this.measure(packet))
    const { written } = this.encoder.encodeInto(packet.text, body)
    const length = written + 1

    target[offset] = length >> 8
    target[offset + 1] = length & 0xff
    target[offset + 2] = 2
    return 3 + written
  }
}
```

`ChatProtocol` hands one out with `public override straight(): DirectWriter { return new ChatWriter() }`. Each codec asks for it once.

The codec only writes this way when nothing outbound sits between it and the socket. It reserves `measure` bytes in the channel's staging buffer, calls `write`, and gives back what wasn't used. If there's no room, like for a packet over 4 KiB or on a WebSocket channel, or `write` returns -1, the packet goes through `encode` instead.

## The codec

`PacketCodec` is a [`ByteToMessageDecoder`](/guide/codecs) with the outbound half already written. One handler does both directions. Packets written to the channel go through the protocol's `DirectWriter` or `encode`. Bytes and `ByteBuf`s pass straight through. You write `decode`.

```ts twoslash
import { Protocol } from '@netifyjs/protocol'

declare class ChatProtocol extends Protocol {
  public constructor()
  public codec(): ChatCodec
  public read(opcode: number, body: ByteBuf): object | null
  public encode(packet: unknown): Uint8Array | null
}
// ---cut---
import { type ByteBuf, type HandlerContext } from '@netifyjs/netify'
import { PacketCodec } from '@netifyjs/protocol'

/**
 * Cuts the stream into frames and reads each one
 * @class
 */
class ChatCodec extends PacketCodec<object> {
  /**
   * Knows the packets
   */
  private readonly chat: ChatProtocol

  /**
   * @param protocol knows the packets
   */
  public constructor(protocol: ChatProtocol) {
    super(protocol)

    this.chat = protocol
  }

  /**
   * Reads every whole frame
   * @param context the connection
   * @param input bytes so far
   * @param out where packets go
   */
  protected override decode(
    context: HandlerContext,
    input: ByteBuf,
    out: object[],
  ): void {
    while (input.isReadable(2)) {
      const start = input.readerIndex
      const length = input.getUint16(start)
      if (!input.isReadable(2 + length)) return

      input.skipBytes(2)
      const opcode = input.readUint8()
      const packet = this.chat.read(opcode, input.readSlice(length - 1))
      if (packet === null) throw new Error('Opcode is unknown')

      this.push(out, packet, start)
    }
  }
}
```

The base class keeps `this.protocol` typed as a plain `Protocol`, which is why the codec keeps its own `chat` field for `read`.

Call `this.push(out, packet, start)` with the reader index the frame began at. Don't push to `out` yourself. If the codec is taken out of the pipeline partway through a read, its `rewind` uses those indexes to pass on the bytes of the packets nobody handled. Packets decoded while reads are paused wait in the codec and go on once reads resume.

Half a frame is normal on TCP. Return without consuming it and `decode` runs again when more arrives. The second argument to `super` takes the usual decoder limits, like `maxCumulation`. A `decode` that throws closes the connection.

A slice of `input` is a view of the decoder's buffer. Turn what you need into strings or numbers, like `read` does here, or copy the bytes if a packet keeps them after the read.

`PacketCodec.on(channel)` finds the codec a channel was set up with, or null.

## Handling packets

A handler is a class with decorated methods. `@on(Login)` routes every `Login` to that method. `PacketDispatcher.of<Player>()` says what `session.user` holds.

```ts twoslash
import { PacketCodec, Protocol } from '@netifyjs/protocol'

declare class Login {
  public readonly name: string
  private constructor()
  public static of(name: string): Login
}
declare class Chat {
  public readonly text: string
  private constructor()
  public static of(text: string): Chat
}
declare class ChatCodec extends PacketCodec<object> {
  public constructor(protocol: ChatProtocol)
  protected decode(): void
}
declare class ChatProtocol extends Protocol {
  public constructor()
  public codec(): ChatCodec
  public encode(packet: unknown): Uint8Array | null
}
// ---cut---
import { ServerBootstrap, type Channel } from '@netifyjs/netify'
import { PacketDispatcher, type Session, on } from '@netifyjs/protocol'

/**
 * Someone who's logged in
 */
type Player = {
  /**
   * Name they chat under
   */
  readonly name: string
}

/**
 * Runs the chat
 * @class
 */
class ChatRoom {
  /**
   * Everyone logged in
   */
  private readonly sessions: Set<Session<Player>>

  /**
   * Starts empty
   */
  public constructor() {
    this.sessions = new Set<Session<Player>>()
  }

  /**
   * Lets a client in
   * @param session who's asking
   * @param packet their login
   */
  @on<Login>(Login)
  public login(session: Session<Player>, packet: Login): void {
    session.user = { name: packet.name }
    this.sessions.add(session)
  }

  /**
   * Passes a line on to everyone
   * @param session who said it
   * @param packet their line
   */
  @on<Chat>(Chat)
  public chat(session: Session<Player>, packet: Chat): void {
    if (session.user === null) return

    const line = Chat.of(`${session.user.name}: ${packet.text}`)
    for (const other of this.sessions) other.send(line)
  }
}

const protocol = new ChatProtocol()
const dispatcher = PacketDispatcher.of<Player>().add<ChatRoom>(new ChatRoom())

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<ChatCodec>('chat', protocol.codec())
      .addLast<PacketDispatcher<Player>>('game', dispatcher)
  })
  .bind({ port: 7000 })
```

One dispatcher serves every connection. Add as many handler classes as you like. Two methods for the same packet throw `Packet is already handled` when the second is added. A packet with no method carries on down the pipeline. A subclass that overrides a decorated method gets its own version called.

Methods run synchronously, inside the read that decoded the packet. `session.send` doesn't wait for anything, and every reply written during the read leaves in one write at the end of it.

A method can be `async`. The dispatcher pauses reads on that connection until its promise settles. The next packet from that client waits for it. Other connections carry on. A rejection goes to `exceptionCaught`. [Async work](/guide/handlers#async-work) has more on pausing reads.

## Sessions

Each connection has one `Session`. It's made on first use and kept on the channel.

| Member    | What it does                                                          |
| --------- | --------------------------------------------------------------------- |
| `user`    | Whatever you put there at login, or null                              |
| `channel` | The Netify channel underneath                                         |
| `moved`   | True for a session that came over from another worker                 |
| `send`    | Writes a packet and flushes, going out at the end of the read or turn |
| `close`   | Hangs up once queued bytes have gone, and settles once it's closed    |

Outside a handler, `Session.of<Player>(channel)` gets the session for a channel. A send from outside a read, like a timer or another player's packet, goes out at the end of the current turn. To know a packet reached the socket, `await session.channel.flushed()`. The rest is in [Writing](/guide/how-it-works#writing).

## Connection events

`@when` listens for things that aren't packets. The dispatcher fires `Opened` when a connection arrives and `Closed` when it goes. Anything a handler fires with `fireUserEventTriggered` reaches `@when` too, which is how an [`IdleStateHandler`](/guide/handlers) in front of the codec gets to your game code.

```ts twoslash
declare class Login {
  public readonly name: string
  private constructor()
  public static of(name: string): Login
}
declare class Chat {
  public readonly text: string
  private constructor()
  public static of(text: string): Chat
}
type Player = { readonly name: string }
// ---cut---
import { IdleStateEvent } from '@netifyjs/netify'
import { Closed, Opened, type Session, when } from '@netifyjs/protocol'

class ChatRoom {
  private readonly sessions = new Set<Session<Player>>()

  @when<Opened>(Opened)
  public opened(session: Session<Player>): void {
    session.send(Chat.of('Who are you'))
  }

  @when<IdleStateEvent>(IdleStateEvent)
  public idle(session: Session<Player>): void {
    void session.close()
  }

  @when<Closed>(Closed)
  public closed(session: Session<Player>): void {
    this.sessions.delete(session)
  }
}
```

An event can have several listeners. They run in the order they were added. An `async` listener holds reads on that connection, and the next listener waits for it.

`Opened` doesn't fire for a session that moved to another worker, since it already fired where the client connected. `Closed` fires on the worker the session lives on.

## Routing on a field

Some protocols put every game command in one packet with a name inside it. Give that packet a `route` field and use `@keyed`. The dispatcher picks the method by the value.

```ts twoslash
declare class Command {
  public readonly route: string
  public readonly parameters: readonly string[]
  private constructor()
  public static of(route: string, parameters: readonly string[]): Command
}
// ---cut---
import { type Session, keyed } from '@netifyjs/protocol'

class GameHandler {
  @keyed<Command>(Command, 'move')
  public move(session: Session, packet: Command): void {
    session.send(Command.of('moved', packet.parameters))
  }

  @keyed<Command>(Command, 'take')
  public take(session: Session, packet: Command): void {
    session.send(Command.of('taken', packet.parameters))
  }
}
```

`route` is a string or a number. A value with no `@keyed` method falls back to an `@on(Command)` method if there is one. The SmartFox extension decorators, like `@extension('move')`, are `@keyed` underneath.

## Next

Once it works on one core, [Across cores](/protocols/scaling) has what it takes to run it under `Cluster`.
