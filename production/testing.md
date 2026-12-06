---
title: Testing
description: 'Test Netify handlers, codecs, timeouts and whole servers with bun test, with or without real sockets.'
---

# Testing

You can test a Netify server in memory, pushing bytes into a pipeline and reading what comes out with no ports involved, or start the real server and talk to it over loopback. Both run under `bun test` with nothing else to install.

## A pipeline without sockets

A `Channel` never talks to Bun's socket directly. It goes through a `Transport`, a small type with four methods: `write`, `end`, `pause` and `resume`. If you give a channel a fake transport that records what it's given, you can feed bytes into the pipeline and check the replies, all inside one test.

::: code-group

```ts twoslash [tests/shout/index.test.ts]
import { expect, test } from 'bun:test'
import {
  Channel,
  ConsoleLogger,
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  StringDecoder,
  StringEncoder,
  type HandlerContext,
  type Transport,
} from '@netifyjs/netify'

/**
 * A socket that keeps whatever is written to it
 * @class
 */
class RecordingTransport implements Transport {
  public readonly remoteAddress: string
  public readonly remotePort: number
  public readonly chunks: Uint8Array[]
  public ended: boolean

  public constructor() {
    this.remoteAddress = '127.0.0.1'
    this.remotePort = 40000
    this.chunks = []
    this.ended = false
  }

  public write(bytes: Uint8Array): number {
    this.chunks.push(bytes.slice())
    return bytes.length
  }

  public end(): void {
    this.ended = true
  }

  public pause(): boolean {
    return true
  }

  public resume(): void {
    return
  }

  public text(): string {
    const decoder = new TextDecoder()

    return this.chunks
      .map((chunk: Uint8Array): string => decoder.decode(chunk))
      .join('')
  }
}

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
 * The same setup function the server passes to childHandler
 * @param channel the new connection
 */
const setup = (channel: Channel): void => {
  channel.pipeline
    .addLast<LineBasedFrameDecoder>(
      'framer',
      new LineBasedFrameDecoder({ maxLength: 16 }),
    )
    .addLast<StringDecoder>('decoder', new StringDecoder())
    .addLast<StringEncoder>('encoder', new StringEncoder())
    .addLast<ShoutHandler>('shout', new ShoutHandler())
}

/**
 * A channel on a fake socket with its pipeline in place
 * @param transport where the replies land
 */
const open = (transport: RecordingTransport): Channel => {
  const channel = new Channel(transport, {
    logger: new ConsoleLogger({ level: 'silent' }),
  })

  channel.activate(setup)
  return channel
}

const encoder = new TextEncoder()

test('answers lines that arrive in pieces', (): void => {
  const transport = new RecordingTransport()
  const channel = open(transport)

  channel.receiveBytes(encoder.encode('hel'))
  channel.receiveBytes(encoder.encode('lo\nwor'))
  channel.receiveBytes(encoder.encode('ld\n'))

  expect<string>(transport.text()).toBe('HELLO\nWORLD\n')
})

test('hangs up on a line past the limit', async (): Promise<void> => {
  const transport = new RecordingTransport()
  const channel = open(transport)

  channel.receiveBytes(encoder.encode('x'.repeat(40)))
  await channel.closed

  expect<boolean>(transport.ended).toBe(true)
})
```

:::

Run it with `bun test`. These are the parts worth a closer look:

- `write` copies the bytes with `slice()` before keeping them. The array you're handed may hold something else after the call, because Netify stages small writes in a buffer it reuses. Returning `bytes.length` tells the channel the whole lot went out.
- `pause` returns `true`, which tells the channel this socket can hold reads back. That matters once a handler [pauses reads](/guide/handlers#async-work).
- `channel.activate(setup)` runs the setup function and fires `channelActive`, the same as the server does for each new connection. Pass it the same function your server gives `childHandler` and the test runs the real pipeline.
- `receiveBytes` hands the pipeline one chunk, as if it came off the socket. Splitting a line across calls is how you check the framing copes with TCP cutting messages wherever it likes.
- Replies written during a read go out when the read ends. They're already on the transport by the time `receiveBytes` returns.
- The silent `ConsoleLogger` keeps expected warnings out of the test output. `channel.closed` settles once the channel has shut, whoever closed it.

Writes you make from outside a read, like from a timer or from the test itself, leave at the end of the current turn. Before you check the transport after one of those, `await channel.flushed()`.

## Codecs

A decoder's bugs show up when bytes arrive in odd places: one byte at a time, two messages in one chunk, or a length that lies. You can build that input with `ByteBuf` and pull frames out the same way. The sample reuses `RecordingTransport` from above. Keep it in a shared file under `tests/` and import it in each test.

```ts twoslash
import { type Transport } from '@netifyjs/netify'

declare class RecordingTransport implements Transport {
  public readonly remoteAddress: string
  public readonly remotePort: number
  public readonly chunks: Uint8Array[]
  public ended: boolean
  public constructor()
  public write(bytes: Uint8Array): number
  public end(): void
  public pause(): boolean
  public resume(): void
}
// ---cut---
import { expect, test } from 'bun:test'
import {
  ByteBuf,
  Channel,
  ConsoleLogger,
  InboundHandlerAdapter,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Copies out every frame and error that reaches it
 * @class
 */
class Collector extends InboundHandlerAdapter<ByteBuf> {
  public readonly frames: number[][]
  public readonly errors: unknown[]

  public constructor() {
    super()

    this.frames = []
    this.errors = []
  }

  public override channelRead(context: HandlerContext, frame: ByteBuf): void {
    this.frames.push([...frame.readBytes(frame.readableBytes)])
  }

  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    this.errors.push(error)
  }
}

/**
 * A framed channel with a collector at the end
 * @param transport where the replies land
 * @param collector gets the frames
 */
const open = (transport: RecordingTransport, collector: Collector): Channel => {
  const channel = new Channel(transport, {
    logger: new ConsoleLogger({ level: 'silent' }),
  })

  channel.activate((child: Channel): void => {
    child.pipeline
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 8,
          lengthFieldLength: 2,
          initialBytesToStrip: 2,
        }),
      )
      .addLast<LengthFieldPrepender>(
        'prepender',
        new LengthFieldPrepender({ lengthFieldLength: 2 }),
      )
      .addLast<Collector>('collector', collector)
  })
  return channel
}

test('frames bytes that arrive one at a time', async (): Promise<void> => {
  const transport = new RecordingTransport()
  const collector = new Collector()
  const channel = open(transport, collector)
  const input = ByteBuf.allocate()
    .writeUint16(3)
    .writeBytes(Uint8Array.of(1, 2, 3))
    .writeUint16(1)
    .writeUint8(9)

  for (const byte of input.readBytes(input.readableBytes)) {
    channel.receiveBytes(Uint8Array.of(byte))
  }

  channel.writeAndFlush(Uint8Array.of(7, 8))
  await channel.flushed()

  const output = ByteBuf.wrap(transport.chunks[0] ?? new Uint8Array())
  expect<number[][]>(collector.frames).toEqual([[1, 2, 3], [9]])
  expect<number>(output.readUint16()).toBe(2)
  expect<number[]>([...output.readBytes(2)]).toEqual([7, 8])
})

test('closes on a frame past the limit', async (): Promise<void> => {
  const transport = new RecordingTransport()
  const collector = new Collector()
  const channel = open(transport, collector)

  channel.receiveBytes(ByteBuf.allocate().writeUint16(100).toUint8Array())
  await channel.closed

  expect<string>(String(collector.errors[0])).toBe(
    'DecoderError: Frame is too large',
  )
})
```

The collector copies each frame with `readBytes` instead of keeping the `ByteBuf`. Framers hand out [pooled frames](/guide/bytebuf#pooled-frames) that go back to the pool as soon as `channelRead` returns, and a test that stores them ends up comparing reused memory. The outgoing check writes from the test itself, outside a read. It waits on `flushed()` before it reads the transport.

Your own `ByteToMessageDecoder` or `MessageToByteEncoder` goes in the same place as the built-in ones here. Feeding it one byte at a time is the quickest way to find a decoder that reads past what it has.

## Timeouts

Waiting 30 real seconds for a `ReadTimeoutHandler` to fire would make a slow test suite. Bun's test runner can fake the clock instead. `jest.useFakeTimers()` takes over `setTimeout` and `performance.now()`, and `jest.advanceTimersByTime()` moves them forward on the spot.

```ts twoslash
import { type Transport } from '@netifyjs/netify'

declare class RecordingTransport implements Transport {
  public readonly remoteAddress: string
  public readonly remotePort: number
  public readonly chunks: Uint8Array[]
  public ended: boolean
  public constructor()
  public write(bytes: Uint8Array): number
  public end(): void
  public pause(): boolean
  public resume(): void
}
// ---cut---
import { afterEach, expect, jest, test } from 'bun:test'
import { Channel, ConsoleLogger, ReadTimeoutHandler } from '@netifyjs/netify'

afterEach((): void => {
  jest.useRealTimers()
})

test('drops a client that goes quiet', (): void => {
  jest.useFakeTimers()
  const transport = new RecordingTransport()
  const channel = new Channel(transport, {
    logger: new ConsoleLogger({ level: 'silent' }),
  })

  channel.activate((child: Channel): void => {
    child.pipeline.addLast<ReadTimeoutHandler>(
      'timeout',
      new ReadTimeoutHandler(30_000),
    )
  })

  jest.advanceTimersByTime(20_000)
  channel.receiveBytes(Uint8Array.of(1))
  jest.advanceTimersByTime(20_000)
  expect<boolean>(channel.isActive).toBe(true)

  jest.advanceTimersByTime(11_000)
  expect<boolean>(channel.isActive).toBe(false)
  expect<boolean>(transport.ended).toBe(true)
})
```

Because the read at 20 seconds resets the countdown, the channel is still open at 40 and closed by 51. Switch back to real timers in `afterEach`, or a failed assertion leaves the fake clock running for the next test. `IdleStateHandler` uses the same timers and works the same way.

## Protocol handlers

With `@netifyjs/protocol`, the interesting code sits after the codec and works with packet objects. You can leave the codec out of those tests. `channel.receive(packet, size)` hands a packet to the pipeline as if a codec had decoded it, and an outbound handler at the front catches every packet your handlers send. Any number will do for the size. It only counts towards `channel.bytesRead`. The protocol package tests its own dispatcher this way.

```ts twoslash
import { type Transport } from '@netifyjs/netify'

declare class RecordingTransport implements Transport {
  public readonly remoteAddress: string
  public readonly remotePort: number
  public readonly chunks: Uint8Array[]
  public ended: boolean
  public constructor()
  public write(bytes: Uint8Array): number
  public end(): void
  public pause(): boolean
  public resume(): void
}
// ---cut---
import { expect, test } from 'bun:test'
import {
  Channel,
  ConsoleLogger,
  OutboundHandlerAdapter,
  type HandlerContext,
} from '@netifyjs/netify'
import { PacketDispatcher, on, type Session } from '@netifyjs/protocol'

/**
 * Keeps every packet the handlers send and stops it there
 * @class
 */
class Outbox extends OutboundHandlerAdapter<unknown> {
  public readonly sent: unknown[]

  public constructor() {
    super()

    this.sent = []
  }

  public override write(context: HandlerContext, message: unknown): void {
    this.sent.push(message)
  }
}

/**
 * A request to join a room
 * @class
 */
class Join {
  public readonly room: string

  public constructor(room: string) {
    this.room = room
  }
}

/**
 * The answer to a join
 * @class
 */
class Joined {
  public readonly room: string

  public constructor(room: string) {
    this.room = room
  }
}

/**
 * Lets players into rooms after a slow check
 * @class
 */
class Rooms {
  @on<Join>(Join)
  public async join(session: Session<string>, packet: Join): Promise<void> {
    await Bun.sleep(1)
    session.send(new Joined(packet.room))
  }
}

test('answers joins in the order they came', async (): Promise<void> => {
  const outbox = new Outbox()
  const channel = new Channel(new RecordingTransport(), {
    logger: new ConsoleLogger({ level: 'silent' }),
  })

  channel.activate((child: Channel): void => {
    child.pipeline
      .addLast<Outbox>('outbox', outbox)
      .addLast<
        PacketDispatcher<string>
      >('rooms', PacketDispatcher.of<string>().add<Rooms>(new Rooms()))
  })

  channel.receive(new Join('lobby'), 1)
  channel.receive(new Join('arena'), 1)
  while (outbox.sent.length < 2) await Bun.sleep(1)

  expect<unknown[]>(outbox.sent).toEqual([
    new Joined('lobby'),
    new Joined('arena'),
  ])
})
```

`Outbox` doesn't pass writes on. Packets never reach the transport, and no codec is needed to encode them. The dispatcher holds the second `Join` until the first handler's promise settles, and the test proves the replies keep their order. The loop waits on real time because the handler does. If it never gets two packets, `bun test` fails it after its five second timeout.

To test a ready-made protocol end to end, like SmartFoxServer or Photon, use real sockets as in the next section, with the protocol's client codec in the client pipeline. `SmartFoxPro.client()` gives you one for SmartFoxServer Pro.

## Against a real server

A test over loopback catches what a fake transport can't: the server's bootstrap options, TLS settings, connection limits, and how a real socket splits your writes. Start the server on port `0` and the OS picks a free port, so test files can run side by side.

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

`server.port` gives you the port the OS picked. `Inbox` turns the client's reads into promises, and the test awaits exactly the reply it expects. `server.close()` in `afterEach` stops the listener and closes every connection. Leave it out and `bun test` keeps running after your tests finish, because an open server keeps the process alive.

Tests on the fake transport are quicker and give the same result every run, so keep most of them there and add a few real-socket tests to check the parts fit together.

## Next

- [Deploying](/production/deploying) is about running the server for real.
- [Troubleshooting](/help/troubleshooting) lists the errors these tests are likely to turn up.
