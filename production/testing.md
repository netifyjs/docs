---
title: Testing
description: 'Test Netify handlers, codecs, protocols, timeouts and whole servers with bun test and EmbeddedChannel, with or without real sockets.'
---

# Testing

Test in memory with `EmbeddedChannel`, or start the real server on loopback. Both run under `bun test`.

## A pipeline without sockets

`EmbeddedChannel` runs a pipeline with no socket. Push bytes in, read what comes out either end.

::: code-group

```ts twoslash [tests/shout/index.test.ts]
import { expect, test } from 'bun:test'
import {
  DecoderError,
  EmbeddedChannel,
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  StringDecoder,
  StringEncoder,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Answers every line in capitals
 * @class
 */
class ShoutHandler extends InboundHandlerAdapter<string> {
  public override channelRead(context: HandlerContext, line: string): void {
    context.writeAndFlush(`${line.toUpperCase()}\n`)
  }
}

/**
 * A line server with its pipeline in place
 */
const open = (): EmbeddedChannel =>
  EmbeddedChannel.of(
    new LineBasedFrameDecoder({ maxLength: 16 }),
    new StringDecoder(),
    new StringEncoder(),
    new ShoutHandler(),
  )

const encoder = new TextEncoder()
const decoder = new TextDecoder()

test('answers lines that arrive in pieces', (): void => {
  const channel = open()

  channel.writeInbound(encoder.encode('hel'), encoder.encode('lo\nwor'))
  channel.writeInbound(encoder.encode('ld\n'))

  expect<string[]>(
    channel.outboundMessages.map((bytes: Uint8Array): string =>
      decoder.decode(bytes),
    ),
  ).toEqual(['HELLO\n', 'WORLD\n'])
})

test('hangs up on a line past the limit', (): void => {
  const channel = open()

  expect<() => void>((): void => {
    channel.writeInbound(encoder.encode('x'.repeat(40)))
  }).toThrow(DecoderError)

  expect<boolean>(channel.isActive).toBe(false)
})
```

:::

| Member                       | What it does                                              |
| ---------------------------- | --------------------------------------------------------- |
| `EmbeddedChannel.of(...)`    | An active channel running these handlers in order         |
| `writeInbound(...messages)`  | Feeds bytes or messages in as if the socket read them     |
| `readInbound<T>()`           | The next message that came out the far end, or null       |
| `writeOutbound(...messages)` | Writes and flushes through the pipeline                   |
| `readOutbound()`             | The next flushed bytes, or null                           |
| `outboundMessages`           | Every flushed write not read yet                          |
| `userEvents`                 | Events that reached the end of the pipeline               |
| `settle()`                   | Lets promises and zero timers run, then checks for errors |
| `done()`                     | Closes, and says whether anything was left unread         |

Writes and pooled frames are copied as they come out. `writeInbound` and `writeOutbound` throw the first error that reached the end of the pipeline, and a decoder error closes the channel like a socket would. `EmbeddedChannel.with(options, ...handlers)` takes channel settings, like a logger to read.

## Codecs

Build awkward input with `ByteBuf`: one byte at a time, two messages in one chunk, or a lying length.

```ts twoslash
import { expect, test } from 'bun:test'
import {
  ByteBuf,
  EmbeddedChannel,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
} from '@netifyjs/netify'

/**
 * A framed channel
 */
const open = (): EmbeddedChannel =>
  EmbeddedChannel.of(
    new LengthFieldBasedFrameDecoder({
      maxFrameLength: 8,
      lengthFieldLength: 2,
      initialBytesToStrip: 2,
    }),
    new LengthFieldPrepender({ lengthFieldLength: 2 }),
  )

test('frames bytes that arrive one at a time', (): void => {
  const channel = open()
  const input = ByteBuf.allocate()
    .writeUint16(3)
    .writeBytes(Uint8Array.of(1, 2, 3))
    .writeUint16(1)
    .writeUint8(9)

  for (const byte of input.readBytes(input.readableBytes)) {
    channel.writeInbound(Uint8Array.of(byte))
  }

  const frames = [
    channel.readInbound<ByteBuf>(),
    channel.readInbound<ByteBuf>(),
  ]

  expect<number[][]>(
    frames.map((frame: ByteBuf | null): number[] => [
      ...(frame?.toUint8Array() ?? []),
    ]),
  ).toEqual([[1, 2, 3], [9]])

  channel.writeOutbound(Uint8Array.of(7, 8))
  expect<number[]>([...(channel.readOutbound() ?? [])]).toEqual([0, 2, 7, 8])
})

test('closes on a frame past the limit', (): void => {
  const channel = open()

  expect<() => void>((): void => {
    channel.writeInbound(ByteBuf.allocate().writeUint16(100))
  }).toThrow('Frame is too large')
})
```

Your own `ByteToMessageDecoder` or `MessageToByteEncoder` goes in the same place. Feeding it one byte at a time finds a decoder that reads past what it has.

## Timeouts

`jest.useFakeTimers()` takes over `setTimeout` and `performance.now()`, and `jest.advanceTimersByTime()` moves them forward.

```ts twoslash
import { afterEach, expect, jest, test } from 'bun:test'
import { EmbeddedChannel, ReadTimeoutHandler } from '@netifyjs/netify'

afterEach((): void => {
  jest.useRealTimers()
})

test('drops a client that goes quiet', (): void => {
  jest.useFakeTimers()
  const channel = EmbeddedChannel.of(new ReadTimeoutHandler(30_000))

  jest.advanceTimersByTime(20_000)
  channel.writeInbound(Uint8Array.of(1))
  jest.advanceTimersByTime(20_000)
  expect<boolean>(channel.isActive).toBe(true)

  jest.advanceTimersByTime(11_000)
  expect<boolean>(channel.isActive).toBe(false)
})
```

The read at 20 seconds resets the countdown. Switch back to real timers in `afterEach`, or a failed assertion leaves the fake clock on for the next test. `IdleStateHandler` works the same way.

## Protocols

Put the protocol's codec and your dispatcher in an embedded channel and talk to it in bytes. A second channel with the codec in the client role plays the other end.

```ts twoslash
import { expect, test } from 'bun:test'
import { EmbeddedChannel } from '@netifyjs/netify'
import {
  Field,
  JsonProtocol,
  Packet,
  PacketDispatcher,
  on,
  type Session,
} from '@netifyjs/protocol'

/**
 * A request to join a room
 * @class
 */
class Join extends Packet.of({ room: Field.string({ max: 16 }) }) {}

/**
 * The answer to a join
 * @class
 */
class Joined extends Packet.of({ room: Field.string({ max: 16 }) }) {}

/**
 * Lets players into rooms after a slow check
 * @class
 */
class Rooms {
  @on<Join>(Join)
  public async join(session: Session<string>, packet: Join): Promise<void> {
    await Bun.sleep(1)
    session.send(Joined.of({ room: packet.room }))
  }
}

const server = JsonProtocol.of()
  .add<Join>('join', Join)
  .add<Joined>('joined', Joined)

const client = JsonProtocol.of({ role: 'client' })
  .add<Join>('join', Join)
  .add<Joined>('joined', Joined)

test('answers joins in the order they came', async (): Promise<void> => {
  const channel = EmbeddedChannel.of(
    server.codec(),
    PacketDispatcher.of<string>().add<Rooms>(new Rooms()),
  )

  const player = EmbeddedChannel.of(client.codec())

  player.writeOutbound(Join.of({ room: 'lobby' }), Join.of({ room: 'arena' }))
  for (
    let bytes = player.readOutbound();
    bytes !== null;
    bytes = player.readOutbound()
  ) {
    channel.writeInbound(bytes)
  }

  while (channel.outboundMessages.length < 2) await channel.settle()
  player.writeInbound(...channel.outboundMessages)

  expect<(Joined | null)[]>([
    player.readInbound<Joined>(),
    player.readInbound<Joined>(),
  ]).toEqual([Joined.of({ room: 'lobby' }), Joined.of({ room: 'arena' })])
})
```

The dispatcher holds the second `Join` until the first handler settles. If the replies never come, `bun test` fails after its five second timeout.

### `ProtocolTest`

`ProtocolTest.open` wires a protocol codec and dispatcher onto an `EmbeddedChannel` so tests send and assert typed packets directly. Pass `transport: 'websocket'` to run through the protocol's WebSocket frame codec instead of stream framing.

```ts twoslash
import { expect, test } from 'bun:test'
import {
  Field,
  JsonProtocol,
  Packet,
  PacketDispatcher,
  ProtocolTest,
  on,
  type Session,
} from '@netifyjs/protocol'

/**
 * A request to join a room
 * @class
 */
class Join extends Packet.of({ room: Field.string({ max: 16 }) }) {}

/**
 * The answer to a join
 * @class
 */
class Joined extends Packet.of({ room: Field.string({ max: 16 }) }) {}

/**
 * Lets players into rooms
 * @class
 */
class Rooms {
  /**
   * Answers a join request
   * @param session who asked
   * @param packet the room to join
   */
  @on<Join>(Join)
  public join(session: Session<string>, packet: Join): void {
    session.send(Joined.of({ room: packet.room }))
  }
}

const protocol = JsonProtocol.of()
  .add<Join>('join', Join)
  .add<Joined>('joined', Joined)

test('answers a join packet', async (): Promise<void> => {
  const harness = ProtocolTest.open<string>({
    protocol,
    dispatcher: PacketDispatcher.of<string>().add<Rooms>(new Rooms()),
  })

  harness.send(Join.of({ room: 'lobby' }))
  await harness.settle()

  const reply = harness.expect<Joined>(Joined)
  expect<string>(reply.room).toBe('lobby')
  await harness.close()
})
```

| Member            | What it does                                                          |
| ----------------- | --------------------------------------------------------------------- |
| `channel`         | Underlying `EmbeddedChannel`                                          |
| `entities`        | What the player sees of a world                                       |
| `session`         | `Session<U>` attached to the channel                                  |
| `send(packet)`    | Encodes a packet and feeds it into the inbound pipeline               |
| `sendRaw(bytes)`  | Feeds raw wire bytes or a WebSocket frame straight in                 |
| `read<T>()`       | Decodes and returns the next outbound packet, or `null`               |
| `readAll()`       | Drains every queued outbound packet in order                          |
| `expect<T>(Type)` | Reads the next outbound packet and throws if missing or a wrong class |
| `settle()`        | Lets pending async work finish and rethrows uncaught pipeline errors  |
| `close()`         | Closes the embedded channel                                           |

With [resume](/protocols/resume) or [entities](/protocols/entities) on the protocol, pass the client's side as `client`.

```ts twoslash
import { Entity, Field, type PacketDispatcher } from '@netifyjs/protocol'
import { expect, test } from 'bun:test'
class Player extends Entity.of({ name: Field.string({ max: 16 }) }) {}
declare const dispatcher: PacketDispatcher
// ---cut---
import { JsonProtocol, ProtocolTest, SyncWorld } from '@netifyjs/protocol'

test('shows who is around', async (): Promise<void> => {
  const protocol = JsonProtocol.of().entity<Player>(1, Player)
  const client = JsonProtocol.of({ role: 'client' }).entity<Player>(1, Player)
  const world = SyncWorld.of(protocol)
  const harness = ProtocolTest.open({ protocol, client, dispatcher })
  await harness.settle()

  world.add<Player>(new Player({ name: 'ada' }))
  world.watch(harness.session)
  world.tick()
  await harness.settle()

  const [player] = harness.entities.all<Player>(Player)
  expect<string | undefined>(player?.name).toBe('ada')
  await harness.close()
})
```

## Against a real server

Loopback tests cover bootstrap options, TLS, connection limits and real socket splits. Port `0` lets the OS pick a free port.

```ts twoslash
import { afterEach, beforeEach, expect, test } from 'bun:test'
import {
  Bootstrap,
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  ServerBootstrap,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
  type ServerChannel,
} from '@netifyjs/netify'

/**
 * Answers every line in capitals
 * @class
 */
class ShoutHandler extends InboundHandlerAdapter<string> {
  public override channelRead(context: HandlerContext, line: string): void {
    context.writeAndFlush(`${line.toUpperCase()}\n`)
  }
}

/**
 * Hands lines to a test as they arrive
 * @class
 */
class Inbox extends InboundHandlerAdapter<string> {
  private readonly lines: string[]
  private waiting: ((line: string) => void) | null

  public constructor() {
    super()

    this.lines = []
    this.waiting = null
  }

  public override channelRead(context: HandlerContext, line: string): void {
    if (this.waiting === null) {
      this.lines.push(line)
      return
    }

    this.waiting(line)
    this.waiting = null
  }

  public next(): Promise<string> {
    const line = this.lines.shift()
    if (line !== undefined) return Promise.resolve(line)

    return new Promise<string>((resolve: (line: string) => void): void => {
      this.waiting = resolve
    })
  }
}

/**
 * Text lines in both directions
 * @param channel the connection
 */
const lines = (channel: Channel): void => {
  channel.pipeline
    .addLast<LineBasedFrameDecoder>(
      'framer',
      new LineBasedFrameDecoder({ maxLength: 1024 }),
    )
    .addLast<StringDecoder>('decoder', new StringDecoder())
    .addLast<StringEncoder>('encoder', new StringEncoder())
}

let server: ServerChannel

beforeEach(async (): Promise<void> => {
  server = await new ServerBootstrap()
    .childHandler((channel: Channel): void => {
      lines(channel)
      channel.pipeline.addLast<ShoutHandler>('shout', new ShoutHandler())
    })
    .bind({ hostname: '127.0.0.1', port: 0 })
})

afterEach(async (): Promise<void> => {
  await server.close()
})

test('shouts back over a real socket', async (): Promise<void> => {
  const inbox = new Inbox()
  const client = await new Bootstrap()
    .handler((channel: Channel): void => {
      lines(channel)
      channel.pipeline.addLast<Inbox>('inbox', inbox)
    })
    .connect({ hostname: '127.0.0.1', port: server.port })

  client.writeAndFlush('hello\n')

  expect<string>(await inbox.next()).toBe('HELLO')
  await client.close()
})
```

`server.port` is the port the OS picked. `server.close()` in `afterEach` closes every connection. Without it `bun test` never exits.

Embedded tests are quicker and repeatable. Keep most there and add a few over real sockets.

## Next

- [Deploying](/production/deploying)
- [Troubleshooting](/help/troubleshooting)
