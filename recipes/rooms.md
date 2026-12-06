---
title: Rooms and broadcasts
description: 'Group players into rooms with ChannelGroup, send to everyone or everyone but the sender, encode once with broadcast and clean up empty rooms.'
---

# Rooms and broadcasts

A room is a set of players who hear each other, like a chat channel or a match. In the server below, players join and leave rooms and talk to everyone in one or to everyone but themselves. A room is deleted once it's empty.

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

`ChannelGroup` only knows about channels. Anything else a room needs, like player names, scores or whose turn it is, lives next to it in your own class. `Room` keeps the group for sending and a `Map` for names, and both change together in `join` and `leave`.

A closed channel drops out of every `ChannelGroup` automatically, but your own maps don't know it's gone. `RoomHandler` handles that in `channelInactive`, which runs once when the connection ends, whichever side hung up, and takes the player out of their room.

## Sending to the room

The sample sends two ways, and the difference is where encoding happens.

`members.writeAndFlush(text)` sends the message through each member's pipeline, and `StringEncoder` turns the same string into bytes once per player. It's the easy choice for rare messages like joins and leaves, and the only choice when players have different encoders.

`members.broadcast(bytes)` takes bytes you've already encoded and hands the same array to every member's socket, skipping the pipelines. Chat lines and game state go out far more often, so `say` encodes once and broadcasts. The bytes go out exactly as given, newline included. With a length-prefixed protocol you'd add the prefix yourself:

```ts twoslash
import { ByteBuf, type ChannelGroup } from '@netifyjs/netify'

declare const members: ChannelGroup
declare const message: { readonly type: 'tick'; readonly time: number }
// ---cut---
const body = new TextEncoder().encode(JSON.stringify(message))
const frame = ByteBuf.allocate(4 + body.length)
  .writeUint32(body.length)
  .writeBytes(body)

members.broadcast(frame)
```

Both take a matcher as the second argument. `ChannelGroup.except(channel)` leaves the sender out, and any function from `Channel` to `boolean` works, like one that picks only the players on one team. Leave it out to reach everyone. `broadcast` also returns how many members it reached.

Don't change an array after broadcasting it. Every member holds a reference to it until its socket has taken the bytes.

## Empty rooms

`Lobby.leave` deletes a room once its last player leaves, which keeps the map from filling with dead rooms. It checks the size of the room's own `Map`. The group drops a closed channel a moment after `channelInactive`, and until then its `size` can still count the player who's leaving.

If a room has a game loop or a timer, stop it in the same place you delete the room.

## Over WebSocket

The native `WebSocketBootstrap` has rooms built in as Bun topics. A channel joins with `subscribe`, and one `publish` reaches every subscriber with Bun doing the fan-out natively.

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

`channel.publish` skips the sender and `server.publish` reaches everyone on the topic. There's nothing to create or delete, and closed channels leave their topics without any help. You only clean up your own state, like the player names.

Published messages skip the pipelines on both sides and your encoders never run, so publish a string or bytes you've encoded already. Topics are covered in more detail under [WebSocket](/transports/websocket#rooms).

## Next

- [Game servers](/scaling/games) sends room state on a fixed tick.
- Everything else `ChannelGroup` can do is under [Pipeline](/guide/pipeline#channelgroup).
- [Log players in](/recipes/logins) gives players real names before they join.
