---
title: Your own protocol
description: 'Design a binary wire protocol for Netify with packets, formats, a Protocol and a PacketCodec, then handle it on a server and a client with decorated methods.'
---

# Your own protocol

This walks through a small binary chat protocol, with a server that runs it and a client that talks to it. It's built from the same classes as the SmartFox and Photon protocols, and the steps don't change if you're porting a format your game already speaks.

## The wire format

TCP hands you a stream of bytes with no gaps between messages, and before anything else a protocol needs a way to tell where one message ends. This one puts a length in front of each message. A message with its length in front is called a frame, and it looks like this:

| Bytes | What it holds                                    |
| ----- | ------------------------------------------------ |
| 2     | Length of everything after it, big-endian        |
| 1     | Opcode, the number that says what kind of packet |
| Rest  | Body, here UTF-8 text                            |

There are two kinds of packet. Opcode 1 is a `Login` carrying a name and opcode 2 is a `Chat` carrying a line of text, which the server sends back to everyone.

When you're porting an existing server, its parts line up with these:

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

A packet is a plain class holding what was on the wire. It knows nothing about bytes, and your game code never has to parse anything.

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

`Chat` is the same shape with a `text` field. Give each kind of packet its own class. The dispatcher looks at the class to find the method that handles it.

## Formats

A format reads one kind of packet from the wire and writes it back. `PacketFormat<P, R, W>` is generic over the packet, what it reads from and what it writes to, and here the last two are both a `ByteBuf` holding the frame's body. Each format carries its opcode too, because the encoder has to write it.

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

`ChatLineFormat` does the same for `Chat` with opcode 2.

## The protocol

You build one `Protocol` and every connection shares it. It hands each new connection a codec and turns packets into bytes. Its formats live in a `FormatRegistry`, which looks them up by opcode when reading and by packet class when writing.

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
import { FormatRegistry, Protocol, type Role } from '@netifyjs/protocol'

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
   * @param role which end of the connection this is
   */
  public constructor(role: Role) {
    super(role)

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

`encode` writes a placeholder length, then the opcode and body, and goes back to fill in the length once it's known. For anything that isn't one of its packets it returns null and the codec lets it through untouched. That's how a `ByteBuf` written by another handler still reaches the socket.

The role, `'server'` or `'client'`, says which end of the connection the protocol speaks for. In this chat both ends send the same two packets and the role makes no difference. When the two ends send different packets, the protocol registers different formats for each role, as `SmartFoxPro.server()` and `SmartFoxPro.client()` do.

## The codec

Each connection's codec does the reading. `PacketCodec` is a [`ByteToMessageDecoder`](/guide/codecs) whose outbound side is already written, so one handler covers both directions: packets you write to the channel go through the protocol's `encode` and bytes pass straight through. All you write is `decode`.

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

`decode` runs every time bytes arrive, and on TCP that's often half a frame. If the length says more is coming, the loop returns without reading anything and `decode` runs again when more bytes come in.

Some details that matter:

- Hand each packet on with `this.push(out, packet, start)`, passing the reader index the frame began at. If the codec is taken out of the pipeline halfway through a read, it uses those indexes to pass on the bytes of packets nobody handled yet.
- A slice of `input` is a view into the decoder's buffer, which gets reused. Turn what you need into strings and numbers, like `read` does, or copy the bytes if a packet keeps them.
- The base class types `this.protocol` as a plain `Protocol`. The codec keeps its own `chat` field to get the real type.
- If `decode` throws, the connection closes. Decoder limits go in the second argument to `super`, like `maxCumulation` (the most bytes it buffers while waiting for a frame).

`PacketCodec.on(channel)` finds the codec a channel was set up with, or null.

## Handling packets

Your game logic goes in a class with decorated methods. `@on(Login)` sends every `Login` to that method, along with the connection's session. The type in `PacketDispatcher.of<Player>()` is what `session.user` holds.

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

    const line = Chat.of(`${session.user.name}: ${packet.text}`)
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

One dispatcher serves every connection, and you can add as many handler classes to it as you like. But each packet gets one method. A second one throws `Packet is already handled`. A packet with no method carries on down the pipeline where a later handler can pick it up. If a subclass overrides a decorated method, the dispatcher calls the subclass's version.

Methods run synchronously, inside the read that decoded the packet. `session.send` queues the reply, and all the replies from that read go out together in one write at the end.

When a method has to wait for something, make it `async`. The dispatcher pauses reads on that connection until the promise settles (see [Async work](/guide/handlers#async-work)), so the client's next packet waits while other connections carry on. A rejected promise goes to `exceptionCaught`.

## Sessions

Each connection has one `Session`. It's created the first time something asks for it and kept on the channel.

| Member    | What it does                                                       |
| --------- | ------------------------------------------------------------------ |
| `user`    | Whatever you put there at login, or null                           |
| `channel` | The Netify channel underneath                                      |
| `moved`   | True for a session that came over from another worker              |
| `send`    | Writes a packet and flushes it, going out at the end of the read   |
| `close`   | Hangs up once queued bytes have gone, and settles when it's closed |

Outside a handler, `Session.of<Player>(channel)` gets the session for a channel. A send from outside a read (a timer, say, or something another player did) goes out at the end of the current event loop turn. To know the bytes reached the socket, `await session.channel.flushed()`. The details are under [Writing](/guide/how-it-works#writing).

## Connection events

`@when` listens for things that aren't packets. The dispatcher fires `Opened` when a connection arrives and `Closed` when it goes, and the chat room above uses `Closed` to forget players who left. Anything an earlier handler fires with `fireUserEventTriggered` reaches `@when` as well. An [`IdleStateHandler`](/guide/handlers) in front of the codec can use that to tell your game code a player went quiet.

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
import { Opened, type Session, when } from '@netifyjs/protocol'

class Doorman {
  @when<Opened>(Opened)
  public opened(session: Session<Player>): void {
    session.send(Chat.of('Who are you'))
  }

  @when<IdleStateEvent>(IdleStateEvent)
  public idle(session: Session<Player>): void {
    void session.close()
  }
}
```

Several listeners can share an event. They run in the order they were added, and an `async` one holds reads on that connection while the next listener waits for it.

When a session moves to another worker, `Opened` doesn't fire again there. It already fired where the client connected. `Closed` fires on whichever worker the session lives on.

## Routing on a field

Some protocols put every game command in one packet with the command's name inside it. If you give that packet a `route` field, `@keyed` lets the dispatcher pick the method by the field's value.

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

`route` can be a string or a number. A value with no `@keyed` method falls back to an `@on(Command)` method if there is one. The SmartFox extension decorators like `@extension('move')` are built on `@keyed`.

## A client

On the client you build the same protocol for the client role and use it on a Netify `Bootstrap`. Dispatchers work on clients too, and replies go to decorated methods as they do on the server.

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
    session.send(Login.of('ada'))
    session.send(Chat.of('hello everyone'))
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

channel.writeAndFlush(Chat.of('and one more'))
```

It prints `ada: hello everyone` and then `ada: and one more`, both sent back by the server. Waiting for a particular reply and running many bots at once are on the [Clients](/protocols/clients#your-own-protocol) page.

## Writing straight to the socket

`encode` is fast enough for most protocols. On a busy server, though, each packet it encodes is a fresh `Uint8Array` that the codec then copies into the socket's buffer. To skip that array for the busiest packets (SmartFoxServer Pro does this for raw extension replies), override `straight()` to return a `DirectWriter` with two methods:

- `measure(packet)` gives the most bytes a packet can take, or -1 to leave it to `encode`.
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

`ChatProtocol` hands one out with `public override straight(): DirectWriter { return new ChatWriter() }`, and each codec asks for it once.

The codec writes this way only if nothing outbound sits between it and the socket. It reserves `measure` bytes in the channel's staging buffer, calls `write` and gives back whatever wasn't used. If there's no room (a packet over 4 KiB, or a WebSocket channel) or `write` returns -1, the packet goes through `encode`.

## Next

- [Clients](/protocols/clients): the full client, with bots for load tests
- [Across cores](/protocols/scaling#your-own-protocol): running the protocol under `Cluster` once it works on one core
