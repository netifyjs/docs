---
title: Testing
description: 'Test Netify handlers, codecs, timeouts and whole servers with bun test, with or without real sockets.'
---

# Testing

Test in memory with no ports, or start the real server on loopback. Both run under `bun test`.

## A pipeline without sockets

A `Channel` talks to the socket through a `Transport` with four methods: `write`, `end`, `pause` and `resume`. Give it a fake one that records writes, then feed bytes in and check the replies.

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

Worth noticing:

- `write` copies with `slice()`, because Netify reuses the buffer it stages small writes in. Returning `bytes.length` means it all went out.
- `pause` returning `true` says the socket can hold reads back, for handlers that [pause reads](/guide/handlers#async-work).
- `channel.activate(setup)` runs the setup function and fires `channelActive`. Pass it the function your server gives `childHandler`.
- `receiveBytes` hands the pipeline one chunk. Split lines across calls to test framing.
- Replies written during a read are on the transport when `receiveBytes` returns.
- `channel.closed` settles once the channel has shut, whoever closed it.

Writes from outside a read, like from the test itself, leave at the end of the turn. `await channel.flushed()` before you check them.

## Codecs

Build awkward input with `ByteBuf`: one byte at a time, two messages in one chunk, or a lying length. The sample reuses `RecordingTransport`. Keep it in a shared file under `tests/`.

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

The collector copies each frame with `readBytes`. Framers hand out [pooled frames](/guide/bytebuf#pooled-frames) that go back to the pool when `channelRead` returns.

Your own `ByteToMessageDecoder` or `MessageToByteEncoder` goes in the same place. Feeding it one byte at a time finds a decoder that reads past what it has.

## Timeouts

`jest.useFakeTimers()` takes over `setTimeout` and `performance.now()`, and `jest.advanceTimersByTime()` moves them forward.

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

The read at 20 seconds resets the countdown. Switch back to real timers in `afterEach`, or a failed assertion leaves the fake clock on for the next test. `IdleStateHandler` works the same way.

## Protocol handlers

Leave the codec out. `channel.receive(packet, size)` hands in a decoded packet, and an outbound handler at the front catches what your handlers send. The size only counts towards `channel.bytesRead`.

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

`Outbox` doesn't pass writes on, so no codec is needed. The dispatcher holds the second `Join` until the first handler settles. If two packets never arrive, `bun test` fails after its five second timeout.

To test a ready-made protocol end to end, use real sockets with the protocol's client codec. `SmartFoxPro.client()` gives you one for SmartFoxServer Pro.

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

Fake transport tests are quicker and repeatable. Keep most there and add a few over real sockets.

## Next

- [Deploying](/production/deploying)
- [Troubleshooting](/help/troubleshooting)
