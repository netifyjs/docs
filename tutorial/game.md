---
title: 'Tutorial: a game loop'
description: 'Add a 20 tick a second game loop to the Netify server, with clamped movement input, encode-once broadcasts and slow clients handled.'
---

# A game loop

Now the players get a position on a map and start to move. Each player says which way they're heading, and the server moves everyone 20 times a second, sending each room where its players are after every step.

## Ticks

Most games don't send every change the moment it happens. A timer fires a few times a second instead, and on each tick the server updates the world and sends every player the part they can see. Traffic stays steady however busy the players are, and the server has one place to decide how far anyone can move.

This server ticks 20 times a second, every 50 milliseconds. Players send a `move` message with a direction whenever they press or release a key, and the server keeps that direction and applies it on each tick.

## The server

Replace `server.ts` with this version.

::: code-group

```ts twoslash [server.ts]
import {
  AttributeKey,
  ByteBuf,
  ChannelGroup,
  ConsoleLogger,
  DecoderError,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  MessageToMessageDecoder,
  MessageToMessageEncoder,
  QueueFullError,
  ServerBootstrap,
  SimpleInboundHandler,
  StringDecoder,
  StringEncoder,
  type Channel,
  type ChannelMatcher,
  type HandlerContext,
} from '@netifyjs/netify'

type ClientMessage =
  | { readonly type: 'login'; readonly name: string }
  | { readonly type: 'join'; readonly room: string }
  | { readonly type: 'chat'; readonly text: string }
  | { readonly type: 'move'; readonly dx: number; readonly dy: number }

type Position = {
  readonly name: string
  readonly x: number
  readonly y: number
}

type ServerMessage =
  | { readonly type: 'welcome'; readonly rooms: readonly string[] }
  | { readonly type: 'refused'; readonly reason: string }
  | { readonly type: 'joined'; readonly room: string; readonly name: string }
  | { readonly type: 'left'; readonly room: string; readonly name: string }
  | { readonly type: 'chat'; readonly name: string; readonly text: string }
  | { readonly type: 'state'; readonly players: readonly Position[] }

class JsonDecoder extends MessageToMessageDecoder<string, ClientMessage> {
  protected override accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  protected override decode(
    context: HandlerContext,
    text: string,
    out: ClientMessage[],
  ): void {
    const message: unknown = JSON.parse(text)
    if (!JsonDecoder.valid(message)) {
      throw new DecoderError('Message is not valid')
    }

    out.push(message)
  }

  private static valid(value: unknown): value is ClientMessage {
    if (typeof value !== 'object' || value === null) return false

    const fields = value as Record<string, unknown>
    switch (fields['type']) {
      case 'login':
        return typeof fields['name'] === 'string'
      case 'join':
        return typeof fields['room'] === 'string'
      case 'chat':
        return typeof fields['text'] === 'string'
      case 'move':
        return (
          typeof fields['dx'] === 'number' && typeof fields['dy'] === 'number'
        )
      default:
        return false
    }
  }
}

class JsonEncoder extends MessageToMessageEncoder<ServerMessage, string> {
  protected override accepts(message: unknown): message is ServerMessage {
    return typeof message === 'object' && message !== null && 'type' in message
  }

  protected override encode(
    context: HandlerContext,
    message: ServerMessage,
    out: string[],
  ): void {
    out.push(JSON.stringify(message))
  }
}

class Room {
  public static readonly width: number = 640
  public static readonly height: number = 360
  private static readonly utf8: TextEncoder = new TextEncoder()
  private static readonly keepingUp: ChannelMatcher = (
    channel: Channel,
  ): boolean => channel.isWritable

  public readonly name: string
  public readonly players: ChannelGroup

  public constructor(name: string) {
    this.name = name
    this.players = new ChannelGroup()
  }

  public send(message: ServerMessage): void {
    this.players.writeAndFlush(message)
  }

  public tick(): void {
    if (this.players.size === 0) return

    const positions: Position[] = []
    for (const channel of this.players) {
      const player = channel.attributes.get<Player>(playerKey)
      if (player === null) continue

      player.step()
      positions.push({ name: player.name, x: player.x, y: player.y })
    }

    const state: ServerMessage = { type: 'state', players: positions }
    const body = Room.utf8.encode(JSON.stringify(state))
    this.players.broadcast(Room.prefixed(body), Room.keepingUp)
  }

  private static prefixed(body: Uint8Array): ByteBuf {
    return ByteBuf.allocate(4 + body.length)
      .writeUint32(body.length)
      .writeBytes(body)
  }
}

class Player {
  public static readonly speed: number = 5

  public readonly name: string
  public room: Room | null
  public x: number
  public y: number
  private dx: number
  private dy: number

  public constructor(name: string) {
    this.name = name
    this.room = null
    this.x = 0
    this.y = 0
    this.dx = 0
    this.dy = 0
  }

  public place(): void {
    this.x = Math.floor(Math.random() * Room.width)
    this.y = Math.floor(Math.random() * Room.height)
  }

  public steer(dx: number, dy: number): void {
    this.dx = Player.clamp(dx, -1, 1)
    this.dy = Player.clamp(dy, -1, 1)
  }

  public step(): void {
    this.x = Player.clamp(this.x + this.dx * Player.speed, 0, Room.width)
    this.y = Player.clamp(this.y + this.dy * Player.speed, 0, Room.height)
  }

  private static clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value))
  }
}

const playerKey = new AttributeKey<Player>('player')

class World {
  public readonly rooms: Map<string, Room>
  public readonly names: Set<string>

  public constructor(rooms: readonly string[]) {
    this.rooms = new Map<string, Room>()
    this.names = new Set<string>()

    for (const name of rooms) {
      this.rooms.set(name, new Room(name))
    }
  }

  public tick(): void {
    for (const room of this.rooms.values()) {
      room.tick()
    }
  }
}

const logger = new ConsoleLogger()

class GameHandler extends SimpleInboundHandler<ClientMessage> {
  private readonly world: World

  public constructor(world: World) {
    super()

    this.world = world
  }

  public override channelInactive(context: HandlerContext): void {
    const player = context.channel.attributes.get<Player>(playerKey)
    if (player === null) return

    this.leave(context.channel, player)
    this.world.names.delete(player.name)
  }

  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    if (error instanceof QueueFullError) {
      logger.warn({ channel: context.channel.id }, 'Player fell behind')
      return
    }

    logger.warn({ err: error, channel: context.channel.id }, 'Player failed')
    void context.close()
  }

  protected override accepts(message: unknown): message is ClientMessage {
    return typeof message === 'object' && message !== null
  }

  protected override messageReceived(
    context: HandlerContext,
    message: ClientMessage,
  ): void {
    if (message.type === 'login') {
      this.login(context, message.name)
      return
    }

    const player = context.channel.attributes.get<Player>(playerKey)
    if (player === null) {
      GameHandler.reply(context, { type: 'refused', reason: 'Log in first' })
      return
    }

    switch (message.type) {
      case 'join':
        this.join(context, player, message.room)
        break
      case 'chat':
        this.chat(context, player, message.text)
        break
      case 'move':
        player.steer(message.dx, message.dy)
        break
    }
  }

  private login(context: HandlerContext, name: string): void {
    const reason = this.refusal(context.channel, name)
    if (reason !== null) {
      GameHandler.reply(context, { type: 'refused', reason })
      return
    }

    this.world.names.add(name)
    context.channel.attributes.set<Player>(playerKey, new Player(name))
    GameHandler.reply(context, {
      type: 'welcome',
      rooms: [...this.world.rooms.keys()],
    })
  }

  private refusal(channel: Channel, name: string): string | null {
    if (channel.attributes.has<Player>(playerKey)) return 'Already logged in'
    if (!/^\w{1,16}$/.test(name)) return 'Name is not allowed'
    if (this.world.names.has(name)) return 'Name is taken'

    return null
  }

  private join(context: HandlerContext, player: Player, name: string): void {
    const room = this.world.rooms.get(name)
    if (room === undefined) {
      GameHandler.reply(context, { type: 'refused', reason: 'No such room' })
      return
    }

    if (room === player.room) return

    this.leave(context.channel, player)
    player.room = room
    player.place()
    room.players.add(context.channel)
    room.send({ type: 'joined', room: room.name, name: player.name })
  }

  private leave(channel: Channel, player: Player): void {
    const room = player.room
    if (room === null) return

    room.players.remove(channel)
    player.room = null
    room.send({ type: 'left', room: room.name, name: player.name })
  }

  private chat(context: HandlerContext, player: Player, text: string): void {
    if (player.room === null) {
      GameHandler.reply(context, { type: 'refused', reason: 'Join a room' })
      return
    }

    player.room.send({
      type: 'chat',
      name: player.name,
      text: text.slice(0, 200),
    })
  }

  private static reply(context: HandlerContext, message: ServerMessage): void {
    context.writeAndFlush(message)
  }
}

const world = new World(['lobby', 'forest', 'cave'])

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 4096,
          lengthFieldLength: 4,
          initialBytesToStrip: 4,
        }),
      )
      .addLast<LengthFieldPrepender>(
        'prepender',
        new LengthFieldPrepender({ lengthFieldLength: 4 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<JsonDecoder>('jsonDecoder', new JsonDecoder())
      .addLast<JsonEncoder>('jsonEncoder', new JsonEncoder())
      .addLast<GameHandler>('game', new GameHandler(world))
  })
  .bind({ port: 9000 })

setInterval((): void => {
  world.tick()
}, 1000 / 20)

console.log(`Game server on port ${String(server.port)}`)
```

:::

## Moving

`ClientMessage` has a new `move` message with a direction in `dx` and `dy`, and `ServerMessage` has a `state` message listing each player's name and position.

A `move` doesn't move anyone. It sets the player's direction, and `step` moves them by `Player.speed` on the next tick. If each `move` moved the player, a client that sent a hundred a second would run five times faster than one that sent twenty. Tied to the tick, everyone moves at the same pace.

`steer` clamps both parts of the direction to the range -1 to 1, and `step` keeps the position inside the room. A client might be buggy, or someone might send `{"type":"move","dx":1000,"dy":0}` on purpose, and the server owns the positions either way.

Players get a random spot when they join a room.

## The tick

`setInterval` calls `World.tick` every 50 milliseconds, which calls `Room.tick` on each room. A room with nobody in it returns straight away. Otherwise it steps each player, collects the positions and sends one `state` message to everyone in the room.

The positions come from the `Player` stored on each channel's attributes in the last part. All the room has is a `ChannelGroup` of channels, and it reads the attribute to get from each channel to the player behind it.

## Encoding once

`Room.send` writes through each member's pipeline, so every member's encoders run on the message. That's fine for a chat line. But the state goes to every player in the room 20 times a second, and running `JSON.stringify` once per player per tick on the same message soon adds up.

`ChannelGroup.broadcast` skips the pipelines. You hand it bytes that are ready to send, and it puts the same bytes in every member's outbound buffer without copying them. The tick turns the state into JSON and then UTF-8 once, and every player gets those bytes.

With the pipeline skipped the prepender doesn't run either, and the bytes have to carry their own length prefix. `prefixed` writes it into a `ByteBuf`, Netify's growable byte buffer, the same way `LengthFieldPrepender` would. Leave the prefix off and the client's framer reads the first 4 bytes of JSON as a length.

JSON is easy to read while you're building, but it's big. A room of 50 players sends about 2 KB a tick as JSON, and the same positions fit in about 350 bytes once they're [packed as bits](/scaling/games#packing-state) with a number in place of each name.

## Slow clients

Some players will have a slow connection, or a laptop that goes to sleep. The server keeps writing to them and their bytes pile up in memory, waiting to go out.

Netify tracks how much is waiting for each channel. Once it passes the high water mark, 64 KiB by default, `channel.isWritable` turns false until the player catches up. The tick's `keepingUp` matcher skips those players, since the next tick would replace anything queued for them.

Chat still goes through `writeAndFlush` and still queues. If a player falls far enough behind that more than `maxPendingBytes` is waiting (4 MiB by default), Netify gives up on them. It passes a `QueueFullError` to `exceptionCaught` and closes the connection itself, and the handler only has to log it. Both limits can be changed, as described under [Backpressure](/guide/how-it-works#backpressure).

## Trying it

The client from the last part now prints a `state` message 20 times a second. Add a `/move` command to it so you can steer.

::: code-group

```ts twoslash [client.ts]
import {
  Bootstrap,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  SimpleInboundHandler,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

class Printer extends SimpleInboundHandler<string> {
  protected override accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  protected override messageReceived(
    context: HandlerContext,
    text: string,
  ): void {
    console.log(text)
  }
}

const channel = await new Bootstrap()
  .handler((child: Channel): void => {
    child.pipeline
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 64 * 1024,
          lengthFieldLength: 4,
          initialBytesToStrip: 4,
        }),
      )
      .addLast<LengthFieldPrepender>(
        'prepender',
        new LengthFieldPrepender({ lengthFieldLength: 4 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<Printer>('printer', new Printer())
  })
  .connect({ hostname: '127.0.0.1', port: 9000 })

const send = (message: object): void => {
  channel.writeAndFlush(JSON.stringify(message))
}

send({ type: 'login', name: Bun.argv[2] ?? 'guest' })
send({ type: 'join', room: Bun.argv[3] ?? 'lobby' })

for await (const line of console) {
  const [command, dx, dy] = line.split(' ')

  if (command === '/move') {
    send({ type: 'move', dx: Number(dx), dy: Number(dy) })
  } else if (line.trim() !== '') {
    send({ type: 'chat', text: line })
  }
}
```

:::

```sh
bun client.ts ada lobby
```

Type `/move 1 0` and the `x` in each `state` line goes up by 5 a tick until it reaches 640. `/move 0 0` stops.

```text
{"type":"state","players":[{"name":"ada","x":312,"y":140}]}
{"type":"state","players":[{"name":"ada","x":317,"y":140}]}
{"type":"state","players":[{"name":"ada","x":322,"y":140}]}
```

## Next

- [A browser client](/tutorial/browser) draws the room in a web page.
- [Game servers](/scaling/games) goes further with zones, packed state and picking a transport.
