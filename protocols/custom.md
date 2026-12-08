---
title: Your own protocol
description: 'Write a wire format of your own for Netify with a Protocol and a PacketCodec, keep schema packets and their checks, and handle it on a server and a client.'
---

# Your own protocol

The [built-in formats](/protocols/formats) cover most games. When your game already speaks something they don't, like a header with flags or text with its own escaping, write a `Protocol` and a `PacketCodec` yourself. This page builds a small binary chat by hand to show the parts.

## The wire format

TCP is a stream with no gaps between messages. This protocol puts a length in front of each one, making a frame:

| Bytes | What it holds                                    |
| ----- | ------------------------------------------------ |
| 2     | Length of everything after it, big-endian        |
| 1     | Opcode, the number that says what kind of packet |
| Rest  | Body, here UTF-8 text                            |

Opcode 1 is a `Login` carrying a name. Opcode 2 is a `Chat` carrying a line of text, which the server sends to everyone.

An existing server's parts line up like this:

| In your old server               | Here                                  |
| -------------------------------- | ------------------------------------- |
| A message struct or class        | A [packet](/protocols/packets) class  |
| Its read and write functions     | `read` and `encode` on a `Protocol`   |
| The loop that cuts up the stream | `decode` on a `PacketCodec`           |
| The switch over opcodes          | `@on` methods on a `PacketDispatcher` |
| Per connection state             | `session.user`                        |
| Connect and disconnect hooks     | `@when(Opened)` and `@when(Closed)`   |

## Packets

Packets are schema classes, the same as with the built-in formats. Your protocol does the reading and writing, and the schema still holds the rules.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

/**
 * A client giving its name
 * @class
 */
class Login extends Packet.of({ name: Field.string({ min: 1, max: 16 }) }) {}

/**
 * A line of chat
 * @class
 */
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
```

The dispatcher routes by class, so each kind of packet needs its own.

## The protocol

Every connection shares one `Protocol`. It hands out codecs, reads packets out of frames and turns packets into bytes.

```ts twoslash
import { Field, Packet, PacketCodec } from '@netifyjs/protocol'
class Login extends Packet.of({ name: Field.string({ min: 1, max: 16 }) }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
declare class ChatCodec extends PacketCodec<object> {
  public constructor(protocol: ChatProtocol)
  protected decode(): void
}
// ---cut---
import { ByteBuf, DecoderError, EncoderError } from '@netifyjs/netify'
import { Protocol, type Role, type SchemaType } from '@netifyjs/protocol'

/**
 * Frames of a two byte length, an opcode and a body
 * @class
 */
class ChatProtocol extends Protocol {
  /**
   * @param role which end of the connection this is
   */
  public constructor(role: Role) {
    super(role)
  }

  /**
   * A decoder for one connection
   */
  public codec(): ChatCodec {
    return new ChatCodec(this)
  }

  /**
   * A packet from its opcode and body
   * @param opcode the byte that names the packet
   * @param body everything after it
   */
  public read(opcode: number, body: ByteBuf): Login | Chat {
    const text = body.readString(body.readableBytes)

    if (opcode === 1) {
      return ChatProtocol.checked<Login>(Login, Login.of({ name: text }))
    }

    if (opcode === 2) {
      return ChatProtocol.checked<Chat>(Chat, Chat.of({ text }))
    }

    throw new DecoderError('Opcode is unknown')
  }

  /**
   * A packet as one frame, or null for anything else
   * @param packet what's being sent
   */
  public encode(packet: unknown): Uint8Array | null {
    if (!(packet instanceof Login || packet instanceof Chat)) return null

    const type = packet instanceof Login ? Login : Chat
    const reason = type.schema.refusal(packet)
    if (reason !== null) throw new EncoderError(reason)

    const frame = ByteBuf.allocate(64)
    frame.writeUint16(0).writeUint8(packet instanceof Login ? 1 : 2)
    frame.writeString(packet instanceof Login ? packet.name : packet.text)
    frame.setUint16(0, frame.readableBytes - 2)

    return frame.readBytes(frame.readableBytes)
  }

  /**
   * A packet that keeps to its schema
   * @param type the packet class
   * @param packet what was read
   */
  private static checked<P>(type: SchemaType<P>, packet: P): P {
    const reason = type.schema.refusal(packet)
    if (reason !== null) throw new DecoderError(reason)

    return packet
  }
}
```

| Piece                    | What it does                                                |
| ------------------------ | ----------------------------------------------------------- |
| `Login.of(values)`       | Builds a packet without checking it                         |
| `schema.refusal(packet)` | The first rule a packet breaks, or null                     |
| `encode` returning null  | Hands anything that isn't its packet on down the pipeline   |
| The role                 | `'server'` or `'client'`, which end the protocol speaks for |

`encode` writes a placeholder length, then the opcode and body, then fills in the length.

## The codec

`PacketCodec` is a [`ByteToMessageDecoder`](/guide/codecs) with the outbound side done. Packets go through the protocol's `encode` and bytes pass through. You write `decode`.

```ts twoslash
import { Protocol } from '@netifyjs/protocol'

declare class ChatProtocol extends Protocol {
  public constructor()
  public codec(): ChatCodec
  public read(opcode: number, body: ByteBuf): object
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
      this.push(out, packet, start)
    }
  }
}
```

`decode` runs whenever bytes arrive, often half a frame. If the frame isn't complete, it returns without reading and runs again later.

- Pass on each packet with `this.push(out, packet, start)`, giving the reader index the frame began at. If the codec is removed mid-read, it uses those to pass on unhandled bytes.
- A slice of `input` is a view into a reused buffer. Read strings and numbers out of it, or copy the bytes if a packet keeps them.
- `this.protocol` is typed as a plain `Protocol`, so the codec keeps its own `chat` field.
- If `decode` throws, the connection closes. Limits like `maxCumulation`, the most bytes buffered while waiting for a frame, go in the second argument to `super`.

`PacketCodec.on(channel)` finds the codec a channel was set up with, or null.

## Handling packets

`@on(Login)` sends every `Login` to that method with the connection's session. `PacketDispatcher.of<Player>()` sets the type of `session.user`.

```ts twoslash
import { Field, Packet, PacketCodec, Protocol } from '@netifyjs/protocol'
class Login extends Packet.of({ name: Field.string({ min: 1, max: 16 }) }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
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
import {
  Closed,
  PacketDispatcher,
  type Session,
  on,
  when,
} from '@netifyjs/protocol'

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

    const line = Chat.of({ text: `${session.user.name}: ${packet.text}` })
    for (const other of this.sessions) other.send(line)
  }

  /**
   * Forgets a client that left
   * @param session who went
   */
  @when<Closed>(Closed)
  public closed(session: Session<Player>): void {
    this.sessions.delete(session)
  }
}

const protocol = new ChatProtocol('server')
const dispatcher = PacketDispatcher.of<Player>().add<ChatRoom>(new ChatRoom())

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<ChatCodec>('chat', protocol.codec())
      .addLast<PacketDispatcher<Player>>('game', dispatcher)
  })
  .bind({ port: 7000 })
```

One dispatcher serves every connection and takes any number of handler classes. Each packet gets one method, and a second throws `Packet is already handled`. A packet with no method carries on down the pipeline. A subclass's override is the one called.

Methods run inside the read that decoded the packet. Replies from that read go out in one write at the end.

An `async` method pauses reads on that connection until it settles (see [Async work](/guide/handlers#async-work)). A rejected promise goes to `exceptionCaught`.

## Sessions

Each connection has one `Session`, created the first time it's asked for.

| Member    | What it does                                                       |
| --------- | ------------------------------------------------------------------ |
| `user`    | Whatever you put there at login, or null                           |
| `channel` | The Netify channel underneath                                      |
| `moved`   | True for a session that came over from another worker              |
| `send`    | Writes a packet and flushes it, going out at the end of the read   |
| `close`   | Hangs up once queued bytes have gone, and settles when it's closed |

Outside a handler, use `Session.of<Player>(channel)`. A send from outside a read goes out at the end of the event loop turn. To wait for the socket, `await session.channel.flushed()`. See [Writing](/guide/how-it-works#writing).

## Connection events

`@when` listens for events that aren't packets, like `Opened` and `Closed`. Anything fired with `fireUserEventTriggered` arrives too, such as idle events from an [`IdleStateHandler`](/guide/handlers).

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Login extends Packet.of({ name: Field.string({ min: 1, max: 16 }) }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
type Player = { readonly name: string }
// ---cut---
import { IdleStateEvent } from '@netifyjs/netify'
import { Opened, type Session, when } from '@netifyjs/protocol'

class Doorman {
  @when<Opened>(Opened)
  public opened(session: Session<Player>): void {
    session.send(Chat.of({ text: 'Who are you' }))
  }

  @when<IdleStateEvent>(IdleStateEvent)
  public idle(session: Session<Player>): void {
    void session.close()
  }
}
```

`@on(Opened)` throws `Event is routed with on` as soon as the class is defined. Any other event that only has an `@on` method, or a packet that only has `@when`, sends the same kind of error to `exceptionCaught`.

Listeners on one event run in the order they were added. An `async` one holds reads and the next listener waits.

A session that moves to another worker doesn't get `Opened` again. `Closed` fires wherever it lives.

## Routing on a field

When one packet carries every command with its name inside, give it a `route` field and `@keyed` picks the method by its value.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
// ---cut---
import { type Session, keyed } from '@netifyjs/protocol'

/**
 * Every command, named by its route
 * @class
 */
class Command extends Packet.of({
  route: Field.string({ max: 16 }),
  parameters: Field.list<string>(Field.string({ max: 32 }), { max: 8 }),
}) {}

class GameHandler {
  @keyed<Command>(Command, 'move')
  public move(session: Session, packet: Command): void {
    session.send(Command.of({ route: 'moved', parameters: packet.parameters }))
  }

  @keyed<Command>(Command, 'take')
  public take(session: Session, packet: Command): void {
    session.send(Command.of({ route: 'taken', parameters: packet.parameters }))
  }
}
```

`route` can be a string or a number. A value with no `@keyed` method falls back to `@on(Command)` if there is one.

## A client

The client builds the protocol in the client role on a Netify `Bootstrap`, with its own dispatcher.

```ts twoslash
import { Field, Packet, PacketCodec, Protocol } from '@netifyjs/protocol'
class Login extends Packet.of({ name: Field.string({ min: 1, max: 16 }) }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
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
import { Bootstrap, type Channel } from '@netifyjs/netify'
import {
  Opened,
  PacketDispatcher,
  type Session,
  on,
  when,
} from '@netifyjs/protocol'

class Chatter {
  @when<Opened>(Opened)
  public opened(session: Session): void {
    session.send(Login.of({ name: 'ada' }))
    session.send(Chat.of({ text: 'hello everyone' }))
  }

  @on<Chat>(Chat)
  public chat(session: Session, packet: Chat): void {
    console.log(packet.text)
  }
}

const protocol = new ChatProtocol('client')
const dispatcher = PacketDispatcher.of().add<Chatter>(new Chatter())

const channel = await new Bootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline
      .addLast<ChatCodec>('chat', protocol.codec())
      .addLast<PacketDispatcher>('chatter', dispatcher)
  })
  .connect({ hostname: '127.0.0.1', port: 7000 })

channel.writeAndFlush(Chat.of({ text: 'and one more' }))
```

It prints `ada: hello everyone` and then `ada: and one more`. Waiting for replies and running bots are in [Clients](/protocols/clients).

## Writing straight to the socket

Each packet `encode` returns is a new `Uint8Array` that gets copied into the socket's buffer. To skip it for busy packets, override `straight()` to return a `DirectWriter`:

- `measure(packet)` gives the most bytes a packet can take, or -1 to leave it to `encode`.
- `write(packet, target, offset)` writes the packet into `target` at `offset` and returns how many bytes it used, or -1.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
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

`ChatProtocol` returns one with `public override straight(): DirectWriter { return new ChatWriter() }`. Each codec asks once.

It's used only with no outbound handler between the codec and the socket. A packet over 4 KiB, a WebSocket channel or a `write` that returns -1 falls back to `encode`. `BinaryProtocol` already writes this way.

## Next

- [Clients](/protocols/clients): the full client, with bots for load tests
- [Across cores](/protocols/scaling): running the protocol on several shards once it works on one core
