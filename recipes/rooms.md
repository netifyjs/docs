---
title: Rooms and broadcasts
description: 'Group players into rooms with ChannelGroup, send to everyone or everyone but the sender, encode once with broadcast and clean up empty rooms.'
---

# Rooms and broadcasts

Players in this server join and leave rooms and talk to everyone in one. A room is deleted once it's empty.

## The server

Players type `/join lobby` to enter a room, `/leave` to go, and anything else is said to the room.

```ts twoslash
import {
  ChannelGroup,
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  ServerBootstrap,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Players who hear each other
 * @class
 */
export class Room {
  /**
   * Turns text into bytes once per message
   */
  private static readonly encoder: TextEncoder = new TextEncoder()

  /**
   * What players call it
   */
  public readonly name: string

  /**
   * Everyone in the room
   */
  private readonly members: ChannelGroup

  /**
   * Player names by channel
   */
  private readonly players: Map<Channel, string>

  /**
   * @param name what players call it
   */
  public constructor(name: string) {
    this.name = name
    this.members = new ChannelGroup()
    this.players = new Map<Channel, string>()
  }

  /**
   * How many players are in
   */
  public get size(): number {
    return this.players.size
  }

  /**
   * Lets a player in and tells the room
   * @param channel their connection
   * @param player their name
   */
  public join(channel: Channel, player: string): void {
    this.members.add(channel)
    this.players.set(channel, player)

    this.members.writeAndFlush(`* ${player} joined ${this.name}\n`)
  }

  /**
   * Lets a player out and tells the rest
   * @param channel their connection
   */
  public leave(channel: Channel): void {
    const player = this.players.get(channel)
    if (player === undefined) return

    this.members.remove(channel)
    this.players.delete(channel)

    this.members.writeAndFlush(`* ${player} left\n`)
  }

  /**
   * Sends a line to everyone but the speaker
   * @param channel who said it
   * @param text what they said
   */
  public say(channel: Channel, text: string): void {
    const player = this.players.get(channel) ?? 'someone'

    const line = Room.encoder.encode(`${player}: ${text}\n`)
    this.members.broadcast(line, ChannelGroup.except(channel))
  }
}

/**
 * Every open room
 * @class
 */
export class Lobby {
  /**
   * Rooms by name
   */
  private readonly rooms: Map<string, Room>

  /**
   * Starts with no rooms
   */
  public constructor() {
    this.rooms = new Map<string, Room>()
  }

  /**
   * Puts a player in a room, opening it if needed
   * @param name which room
   * @param channel their connection
   * @param player their name
   */
  public join(name: string, channel: Channel, player: string): Room {
    const room = this.rooms.get(name) ?? this.open(name)

    room.join(channel, player)
    return room
  }

  /**
   * Takes a player out and drops the room once it's empty
   * @param room where they were
   * @param channel their connection
   */
  public leave(room: Room, channel: Channel): void {
    room.leave(channel)

    if (room.size === 0) this.rooms.delete(room.name)
  }

  /**
   * Makes a new room
   * @param name what to call it
   */
  private open(name: string): Room {
    const room = new Room(name)

    this.rooms.set(name, room)
    return room
  }
}

/**
 * Reads commands and chat from one player
 * @class
 */
export class RoomHandler extends InboundHandlerAdapter<string> {
  /**
   * Shared by every connection
   */
  private readonly lobby: Lobby

  /**
   * Where this player is, or null
   */
  private room: Room | null

  /**
   * @param lobby shared by every connection
   */
  public constructor(lobby: Lobby) {
    super()

    this.lobby = lobby
    this.room = null
  }

  /**
   * Joins, leaves or talks
   * @param context where this handler sits
   * @param line one line of text
   */
  public override channelRead(context: HandlerContext, line: string): void {
    const channel = context.channel

    if (line.startsWith('/join ')) {
      this.leave(channel)
      const player = `guest${String(channel.id)}`
      this.room = this.lobby.join(line.slice(6), channel, player)
      return
    }

    if (line === '/leave') {
      this.leave(channel)
      return
    }

    if (this.room === null) {
      context.writeAndFlush('Join a room first\n')
      return
    }

    this.room.say(channel, line)
  }

  /**
   * Leaves the room on disconnect
   * @param context where this handler sits
   */
  public override channelInactive(context: HandlerContext): void {
    this.leave(context.channel)

    context.fireChannelInactive()
  }

  /**
   * Leaves the current room, if any
   * @param channel this player's connection
   */
  private leave(channel: Channel): void {
    if (this.room !== null) this.lobby.leave(this.room, channel)
    this.room = null
  }
}

const lobby = new Lobby()

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineBasedFrameDecoder>(
        'framer',
        new LineBasedFrameDecoder({ maxLength: 1024 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<RoomHandler>('rooms', new RoomHandler(lobby))
  })
  .bind({ port: 7000 })
```

Open two terminals with `nc localhost 7000`, `/join lobby` in both and start typing.

## A group plus your own state

`ChannelGroup` only knows about channels. Names, scores and the rest live in your own class. `Room` keeps the group and a `Map` of names, and `join` and `leave` change both.

A closed channel drops out of every `ChannelGroup` by itself, but your maps don't know. `RoomHandler` takes the player out of their room in `channelInactive`, which runs once whoever hung up.

## Sending to the room

| Call                                       | Encoding                                              | Used for                                           |
| ------------------------------------------ | ----------------------------------------------------- | -------------------------------------------------- |
| `members.writeAndFlush(text)`              | Through each member's pipeline, once each             | Rare messages, or members with different encoders  |
| `members.broadcast(bytes)`                 | Yours, once, then the same array goes to every socket | Chat lines and game state                          |
| `members.broadcastWhere(bytes, predicate)` | Yours, once, only to active channels that match       | Filtered room updates like teams or nearby players |

`broadcast` sends the bytes exactly as given, newline included. With a length-prefixed protocol you'd add the prefix yourself:

```ts twoslash
import { type ChannelGroup } from '@netifyjs/netify'

declare const members: ChannelGroup
declare const message: { readonly type: 'tick'; readonly time: number }
// ---cut---
import { ByteBuf } from '@netifyjs/netify'

const body = new TextEncoder().encode(JSON.stringify(message))
const frame = ByteBuf.allocate(4 + body.length)
  .writeUint32(body.length)
  .writeBytes(body)

members.broadcast(frame)
```

Both take a matcher as the second argument. `ChannelGroup.except(channel)` leaves the sender out, and any function from `Channel` to `boolean` works. Leave it out to reach everyone. `broadcast` and `broadcastWhere` return how many members they reached, and `broadcastWhere` skips inactive channels automatically.

Don't change an array after broadcasting it. Every member holds a reference until its socket takes the bytes.

## Empty rooms

`Lobby.leave` deletes a room once its last player leaves. It checks the room's own `Map`, because the group's `size` can still count the leaving player until a moment after `channelInactive`.

Stop a room's game loop or timers in the same place.

## Over WebSocket

`WebSocketBootstrap` has rooms built in as Bun topics. A channel joins with `subscribe`, and one `publish` reaches every subscriber.

```ts twoslash
import {
  InboundHandlerAdapter,
  TextWebSocketFrame,
  WebSocketBootstrap,
  WebSocketChannel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Joins rooms and relays chat through topics
 * @class
 */
export class TopicHandler extends InboundHandlerAdapter<unknown> {
  /**
   * The topic this player is on, or null
   */
  private topic: string | null

  /**
   * Starts outside any room
   */
  public constructor() {
    super()

    this.topic = null
  }

  /**
   * Joins a room or talks in it
   * @param context where this handler sits
   * @param message a frame from the browser
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    const channel = context.channel
    if (!(message instanceof TextWebSocketFrame)) return
    if (!(channel instanceof WebSocketChannel)) return

    const text = message.text()
    if (text.startsWith('/join ')) {
      if (this.topic !== null) channel.unsubscribe(this.topic)
      this.topic = `room:${text.slice(6)}`
      channel.subscribe(this.topic)
      return
    }

    if (this.topic !== null) channel.publish(this.topic, text)
  }
}

await new WebSocketBootstrap()
  .options({ path: '/chat' })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<TopicHandler>('topics', new TopicHandler())
  })
  .bind({ port: 8080 })
```

`channel.publish` skips the sender and `server.publish` reaches everyone on the topic. There's nothing to create or delete, and closed channels leave their topics by themselves. You only clean up your own state.

Published messages skip the pipelines and your encoders, so publish a string or bytes you've already encoded. There's more under [WebSocket](/transports/websocket#rooms).

## With `@netifyjs/protocol`

If you use `@netifyjs/protocol`, `PacketRooms` replaces the manual `Lobby` map and disconnect cleanup. Each room is backed by a `PacketGroup`, encodes every broadcast once and drops closed sessions by itself.

```ts twoslash
import {
  Field,
  JsonProtocol,
  Packet,
  PacketRooms,
  type Session,
} from '@netifyjs/protocol'

type Player = { readonly name: string }

class Say extends Packet.of({ text: Field.string({ max: 200 }) }) {}
const protocol = JsonProtocol.of().add<Say>('say', Say)

const rooms = PacketRooms.of<Player>({
  protocol,
  maxRooms: 100,
  maxMembersPerRoom: 50,
  maxRoomsPerSession: 5,
})

declare const session: Session<Player>
rooms.join('lobby', session)
rooms.send('lobby', Say.of({ text: 'hi' }), { except: session })
```

See [Named rooms](/protocols/packets#named-rooms) for the full options list and `sendWhere`.

## Next

- [Game servers](/scaling/games) sends room state on a fixed tick.
- Everything else `ChannelGroup` can do is under [Pipeline](/guide/pipeline#channelgroup).
- [Log players in](/recipes/logins) gives players real names before they join.
