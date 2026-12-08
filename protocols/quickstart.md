---
title: Protocols quick start
description: 'Get a server running with your own JSON lines protocol in a few minutes, and talk to it with nc.'
---

# Quick start

A small protocol of your own, running on Bun, that you can talk to from a terminal.

## Install

```sh
bun add @netifyjs/netify @netifyjs/protocol
```

Use the [TypeScript settings](/guide/installation#typescript-settings) from the main guide, with `experimentalDecorators` off.

## A JSON lines protocol

One JSON object per line, with a `route` that picks the method and some `data`.

```ts twoslash
import {
  type ByteBuf,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'
import {
  PacketCodec,
  PacketDispatcher,
  Protocol,
  type Session,
  keyed,
} from '@netifyjs/protocol'

/**
 * One line off the wire
 * @class
 */
class Command {
  /**
   * Picks the method that handles it
   */
  public readonly route: string

  /**
   * Whatever the line carried
   */
  public readonly data: unknown

  /**
   * @param route picks the method
   * @param data whatever the line carried
   */
  private constructor(route: string, data: unknown) {
    this.route = route
    this.data = data
  }

  /**
   * A command for a route
   * @param route picks the method
   * @param data whatever goes with it
   */
  public static of(route: string, data: unknown = null): Command {
    return new Command(route, data)
  }
}

/**
 * JSON objects, one per line
 * @class
 */
class LineProtocol extends Protocol {
  /**
   * Speaks for the server
   */
  public constructor() {
    super('server')
  }

  /**
   * A decoder for one connection
   */
  public codec(): LineCodec {
    return new LineCodec(this)
  }

  /**
   * A command as one line, or null
   * @param packet what's being sent
   */
  public encode(packet: unknown): Uint8Array | null {
    if (!(packet instanceof Command)) return null

    const line = JSON.stringify({ route: packet.route, data: packet.data })
    return new TextEncoder().encode(`${line}\n`)
  }
}

/**
 * Cuts the stream at each newline
 * @class
 */
class LineCodec extends PacketCodec<Command> {
  /**
   * @param protocol knows the commands
   */
  public constructor(protocol: LineProtocol) {
    super(protocol, { maxCumulation: 64 * 1024 })
  }

  /**
   * Reads every whole line
   * @param context the connection
   * @param input bytes so far
   * @param out where commands go
   */
  protected override decode(
    context: HandlerContext,
    input: ByteBuf,
    out: Command[],
  ): void {
    for (;;) {
      const end = input.indexOf(10)
      if (end === -1) return

      const start = input.readerIndex
      const line = input.readString(end - start)
      input.skipBytes(1)

      const parsed: unknown = JSON.parse(line)
      if (typeof parsed !== 'object' || parsed === null) {
        throw new Error('Line is not an object')
      }

      const { route, data } = parsed as { route?: unknown; data?: unknown }
      if (typeof route !== 'string') throw new Error('Route is missing')

      this.push(out, Command.of(route, data), start)
    }
  }
}

/**
 * Says hello back
 * @class
 */
class Greeter {
  /**
   * Welcomes someone by name
   * @param session who said hello
   * @param packet the hello
   */
  @keyed<Command>(Command, 'hello')
  public hello(session: Session, packet: Command): void {
    session.send(Command.of('welcome', `Hello, ${String(packet.data)}`))
  }
}

const protocol = new LineProtocol()
const dispatcher = PacketDispatcher.of().add<Greeter>(new Greeter())

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineCodec>('lines', protocol.codec())
      .addLast<PacketDispatcher>('game', dispatcher)
  })
  .bind({ port: 7000 })
```

The codec buffers at most `maxCumulation` bytes while it waits for a newline. `@keyed` routes each command by its `route` field.

Type a line into `nc`:

```sh
nc 127.0.0.1 7000
{"route":"hello","data":"Ada"}
```

The server answers with `{"route":"welcome","data":"Hello, Ada"}`. For a binary protocol, see [Your own protocol](/protocols/custom) and its [Netify client](/protocols/clients).

## Next

- [Your own protocol](/protocols/custom): the full walkthrough, with a binary format
- [Clients](/protocols/clients): Netify clients and load-test bots
- [Across cores](/protocols/scaling): the server on every core
