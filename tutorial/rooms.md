---
title: 'Tutorial: logins and rooms'
description: 'Switch the chat server to JSON messages in length-prefixed frames, then add a login step, rooms and per-player state.'
---

# Logins and rooms

Next, players log in with a name and chat with whoever shares their room. The server also switches from lines of text to JSON messages, where every message carries a `type` and new kinds are easy to add later.

## Why lines stop being enough

Lines worked for chat because people type lines. Game messages are data. You could still send one JSON object per line, but the framer would have to look at every byte to find the newline and couldn't tell how big a message was until it turned up. And once you send binary data, any byte can appear in a message, including the newline byte.

A length prefix avoids all of that. Each message starts with 4 bytes that give its size, followed by the message itself:

```text
00 00 00 1d  {"type":"login","name":"ada"}
```

The framer reads the first 4 bytes and knows exactly how much more to wait for. It can also turn away an oversized message before buffering any of it.

## The server

Replace `server.ts` with this version.

::: code-group

```ts twoslash [server.ts]
import {
  AttributeKey,
  ChannelGroup,
  ConsoleLogger,
  DecoderError,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  MessageToMessageDecoder,
  MessageToMessageEncoder,
  ServerBootstrap,
  SimpleInboundHandler,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

type ClientMessage =
  | { readonly type: 'login'; readonly name: string }
  | { readonly type: 'join'; readonly room: string }
  | { readonly type: 'chat'; readonly text: string }

type ServerMessage =
  | { readonly type: 'welcome'; readonly rooms: readonly string[] }
  | { readonly type: 'refused'; readonly reason: string }
  | { readonly type: 'joined'; readonly room: string; readonly name: string }
  | { readonly type: 'left'; readonly room: string; readonly name: string }
  | { readonly type: 'chat'; readonly name: string; readonly text: string }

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
  public readonly name: string
  public readonly players: ChannelGroup

  public constructor(name: string) {
    this.name = name
    this.players = new ChannelGroup()
  }

  public send(message: ServerMessage): void {
    this.players.writeAndFlush(message)
  }
}

class Player {
  public readonly name: string
  public room: Room | null

  public constructor(name: string) {
    this.name = name
    this.room = null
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

console.log(`Game server on port ${String(server.port)}`)
```

:::

## The new pipeline

The line framer is gone, and two pairs of handlers have joined the string codecs:

| Name          | Class                          | Job                                                  |
| ------------- | ------------------------------ | ---------------------------------------------------- |
| `framer`      | `LengthFieldBasedFrameDecoder` | Waits for a whole frame and strips its 4-byte prefix |
| `prepender`   | `LengthFieldPrepender`         | Puts a 4-byte length in front of everything you send |
| `decoder`     | `StringDecoder`                | Turns a frame's bytes into a `string`                |
| `encoder`     | `StringEncoder`                | Turns a `string` into bytes                          |
| `jsonDecoder` | `JsonDecoder`                  | Parses the string and checks it's a `ClientMessage`  |
| `jsonEncoder` | `JsonEncoder`                  | Turns a `ServerMessage` into a JSON string           |
| `game`        | `GameHandler`                  | Logins, rooms and chat                               |

Reads go down the table, and writes from `GameHandler` go back up it. An object it writes becomes a JSON string in `jsonEncoder`, bytes in `encoder`, then a length-prefixed frame in `prepender`. Decoders and encoders can sit side by side in one list because each handler only acts on the type it knows and passes everything else along.

`maxFrameLength` counts the prefix too, and a frame bigger than 4096 bytes raises an error and closes the connection. Chat messages are small and a low limit costs nothing, but it does stop a client from making the server buffer a huge message.

## Messages

`ClientMessage` and `ServerMessage` list every message that can go each way. They're unions on `type`, and a `switch` on `message.type` tells TypeScript exactly which fields are there.

`JsonDecoder` and `JsonEncoder` extend `MessageToMessageDecoder` and `MessageToMessageEncoder`, the base classes for handlers that turn one kind of message into another. You fill in `accepts` and the `decode` or `encode` step, and the base class passes everything else along.

Don't trust what a client sends. `JSON.parse` accepts any JSON at all, and the server only knows how to handle the shapes in `ClientMessage`. `valid` checks the fields before the message goes any further, and by the time it reaches `GameHandler` the types are true. A schema library like Zod or Valibot does the same job if you'd rather not write the checks yourself. If parsing or checking fails, the decoder passes a `DecoderError` to `exceptionCaught`, and the connection closes.

## Logging in

Every message except `login` needs a player. `messageReceived` deals with `login` first and refuses anything else from a connection that hasn't logged in.

`refusal` returns the reason a login can't go ahead, or null. Names are 1 to 16 letters, digits or underscores. `World.names` holds every name in use, and a second player asking for one of them gets turned away. A refusal goes back to the client as a `refused` message, and the connection stays open for the player to try another name.

## Per-player state

Once a player has logged in, the server needs to remember who they are. Every channel has `attributes`, a small map for exactly this. An `AttributeKey<Player>` names an entry and gives it a type, and `attributes.get<Player>(playerKey)` then returns a `Player`, or null before login.

A field on `GameHandler` would work too, since each connection has its own handler. The attribute is better here because other code can reach it through the channel. In the next part the room's game loop walks its channels and reads each player's position from there.

## Rooms

`World` creates the three rooms up front, each with its own `ChannelGroup`. Joining a room takes the player out of their old one, adds their channel to the new room's group and tells everyone in it. The player hears it too, and that's their confirmation. Chat stays inside the room because `Room.send` only writes to that room's group.

## Cleaning up

When a connection closes, `channelInactive` takes the player out of their room and frees their name. The room's group drops closed channels without any help, but the name and the "left" message are yours to handle. Forget the name and a player whose connection drops can't log back in with it.

## Trying it

`nc` can't write the length prefix, so you need a client that speaks the new framing. Netify's `Bootstrap` is the client side of `ServerBootstrap`, and it takes the same codecs. This one prints each message it gets as JSON and sends each line you type as chat.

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
  if (line.trim() !== '') send({ type: 'chat', text: line })
}
```

:::

Run the server, then start two clients with a name and a room each.

```sh
bun server.ts
bun client.ts ada lobby
bun client.ts grace lobby
```

```text
{"type":"welcome","rooms":["lobby","forest","cave"]}
{"type":"joined","room":"lobby","name":"grace"}
{"type":"chat","name":"ada","text":"hello"}
```

Start a third client called `ada` and it gets `{"type":"refused","reason":"Name is taken"}`.

## Next

- [A game loop](/tutorial/game) puts the players on a map and moves them 20 times a second.
- [Codecs](/guide/codecs) covers the other framers and encoders Netify comes with.
