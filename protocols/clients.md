---
title: Protocol clients
description: 'Connect to your own protocol from Bun with a Netify client, wait for replies in tests and run bots for load testing.'
---

# Clients

Your game client, tests and load-test bots all talk to the same server. From Bun, a client runs your protocol in the client role on a Netify [`Bootstrap`](/guide/clients).

## A Netify client

A `PacketDispatcher` after the codec routes replies to decorated methods.

This one logs into the chat server from [Your own protocol](/protocols/custom) and prints every line it gets.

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

/**
 * Logs in and prints the room
 * @class
 */
class Chatter {
  /**
   * Gives a name once connected
   * @param session the connection
   */
  @when<Opened>(Opened)
  public opened(session: Session): void {
    session.send(Login.of({ name: 'ada' }))
  }

  /**
   * Prints each line
   * @param session the connection
   * @param packet a line from the room
   */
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

channel.writeAndFlush(Chat.of({ text: 'hello everyone' }))
```

`Opened` fires before `connect` resolves. You can send from there or from the channel `connect` returns.

## Waiting for a reply

This handler keeps incoming packets and hands out the first one of a given class.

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
import {
  Bootstrap,
  InboundHandlerAdapter,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'
import { type PacketType } from '@netifyjs/protocol'

/**
 * Keeps packets until someone asks for them
 * @class
 */
class Inbox extends InboundHandlerAdapter {
  /**
   * What arrived and wasn't asked for yet
   */
  private readonly packets: object[]

  /**
   * Wakes whoever is waiting
   */
  private wake: () => void

  /**
   * Starts empty
   */
  public constructor() {
    super()

    this.packets = []
    this.wake = (): void => undefined
  }

  /**
   * Keeps one packet
   * @param context the connection
   * @param message what arrived
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (typeof message !== 'object' || message === null) return

    this.packets.push(message)
    this.wake()
  }

  /**
   * The oldest packet of a class, waiting for one if needed
   * @param type packet class to wait for
   */
  public async next<P>(type: PacketType<P>): Promise<P> {
    for (;;) {
      const index = this.packets.findIndex(
        (packet: object): boolean => packet.constructor === type,
      )
      if (index !== -1) return this.packets.splice(index, 1)[0] as P

      const arrived = Promise.withResolvers<void>()
      this.wake = arrived.resolve
      await arrived.promise
    }
  }
}

const protocol = new ChatProtocol('client')
const inbox = new Inbox()

const channel = await new Bootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline
      .addLast<ChatCodec>('chat', protocol.codec())
      .addLast<Inbox>('inbox', inbox)
  })
  .connect({ hostname: '127.0.0.1', port: 7000 })

channel.writeAndFlush(Login.of({ name: 'ada' }))
channel.writeAndFlush(Chat.of({ text: 'ping' }))

const echo = await inbox.next<Chat>(Chat)
```

The [version in the main guide](/guide/clients#waiting-for-a-reply) adds a timeout and fails waiters when the connection closes.

## Load testing

One Bun process can run hundreds of clients. These bots use the `Inbox` from above.

```ts twoslash
import { InboundHandlerAdapter, type HandlerContext } from '@netifyjs/netify'
import {
  Field,
  Packet,
  PacketCodec,
  Protocol,
  type PacketType,
} from '@netifyjs/protocol'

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
declare class Inbox extends InboundHandlerAdapter {
  public constructor()
  public override channelRead(context: HandlerContext, message: unknown): void
  public next<P>(type: PacketType<P>): Promise<P>
}
// ---cut---
import { Bootstrap, type Channel } from '@netifyjs/netify'

/**
 * One connected bot
 */
type Bot = {
  /**
   * Its connection
   */
  readonly channel: Channel
  /**
   * What it has heard
   */
  readonly inbox: Inbox
}

const protocol = new ChatProtocol('client')
const bots: Bot[] = []

for (let index = 0; index < 200; index++) {
  const inbox = new Inbox()
  const channel = await new Bootstrap()
    .handler((channel: Channel): void => {
      channel.pipeline
        .addLast<ChatCodec>('chat', protocol.codec())
        .addLast<Inbox>('inbox', inbox)
    })
    .connect({ hostname: '127.0.0.1', port: 7000 })

  channel.writeAndFlush(Login.of({ name: `bot-${String(index)}` }))
  bots.push({ channel, inbox })
}

const started = performance.now()
for (const bot of bots) {
  bot.channel.writeAndFlush(Chat.of({ text: 'ping' }))
}

for (const bot of bots) {
  for (let heard = 0; heard < bots.length; heard++) {
    await bot.inbox.next<Chat>(Chat)
  }
}

console.log(`${(performance.now() - started).toFixed(1)} ms for every line`)

for (const bot of bots) {
  await bot.channel.close()
}
```

The chat room sends every line to everyone. Each bot sends one and waits to hear all 200.

::: tip
Run the bots on a different machine. On the same one they compete with the server for CPU.
:::

Start bots gradually, or you only measure logins. Check `ulimit -n` on both machines. For UDP, raise the server's receive buffer or drops show up as latency.

## Browser client

For browser apps, `@netifyjs/protocol` includes a zero-dependency browser build (`@netifyjs/protocol/browser` plus single-format entrypoints for Binary, JSON and MessagePack) with `ProtocolClient` for WebSocket framing, RPC, handshakes, reconnect and shard handoff. See [Browser client](/protocols/browser) for the full guide.

## Next

- [Browser client](/protocols/browser): share your packet classes with the browser over WebSocket
- [Your own protocol](/protocols/custom): the server these clients talk to
- [Across cores](/protocols/scaling), once one core isn't enough
