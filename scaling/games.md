---
title: Game servers in JavaScript
description: 'Build a multiplayer game server on Bun or Node.js with Netify. The tick loop, broadcasts, packed state, picking a transport and sharding zones.'
---

# Game servers

Player input is applied to the world as it arrives. A timer fires 20 or 30 times a second, and each tick tells every player what changed near them. The tick decides how many players one server can carry.

The examples follow the `mmo` server in [netifyjs/benchmarks](https://github.com/netifyjs/benchmarks), which runs 5000 players in zones of 50 at 20 ticks a second.

## The short way

[Entities](/protocols/entities) in `@netifyjs/protocol` do the ticking for you. You set properties on the server, and each player gets what changed near them, on WebSocket and UDP.

```ts twoslash
import {
  BinaryProtocol,
  Entity,
  Field,
  SyncWorld,
  type AnyEntity,
} from '@netifyjs/protocol'

/**
 * Someone on the map
 * @class
 */
class Player extends Entity.of({
  x: Field.quantized({ min: -2048, max: 2048, bits: 16 }),
  y: Field.quantized({ min: -2048, max: 2048, bits: 16 }),
}) {}

const protocol = BinaryProtocol.of({ length: 2, opcode: 1 }).entity<Player>(
  1,
  Player,
)

const world = SyncWorld.of(protocol, {
  at: (entity: AnyEntity): Player | null =>
    entity instanceof Player ? entity : null,
}).start(50)

const player = world.add<Player>(new Player({ x: 0, y: 0 }))
player.x += 5
```

The rest of this page builds the same thing by hand, for full control of the bytes.

## The tick

```ts twoslash
import {
  AttributeKey,
  BitWriter,
  ByteBuf,
  ChannelGroup,
  InboundHandlerAdapter,
  LengthFieldBasedFrameDecoder,
  Quantizer,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Positions from -2048 to 2048 in 20 bits, about 4 mm a step
 */
const position = new Quantizer({ min: -2048, max: 2048, bits: 20 })

/**
 * Players who can see each other
 * @class
 */
class Zone {
  /**
   * Most players in one zone
   */
  public static readonly capacity: number = 50

  /**
   * The players' channels
   */
  public readonly group: ChannelGroup

  /**
   * The players
   */
  public readonly players: Set<Player>

  /**
   * Starts empty
   */
  public constructor() {
    this.group = new ChannelGroup()
    this.players = new Set<Player>()
  }

  /**
   * Packs every player into one frame and sends it to the zone
   */
  public broadcast(): void {
    const size = this.players.size * 7
    const snapshot = ByteBuf.allocate(4 + size)
    snapshot.writeUint16(2 + size).writeUint16(this.players.size)

    const bits = new BitWriter(snapshot)
    for (const player of this.players) {
      bits
        .write(player.id, 16)
        .write(position.encode(player.x), 20)
        .write(position.encode(player.z), 20)
    }

    bits.finish()

    this.group.broadcast(snapshot)
  }
}

/**
 * Where a player stands
 */
type Player = {
  /**
   * Id sent in snapshots
   */
  readonly id: number
  /**
   * The player's zone
   */
  readonly zone: Zone
  /**
   * East to west
   */
  x: number
  /**
   * North to south
   */
  z: number
}

/**
 * The player on each channel
 */
const playerKey = new AttributeKey<Player>('player')

/**
 * Joins players up and applies their movement
 * @class
 */
class GameHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Furthest a player may move in one input
   */
  private static readonly maxStep: number = 1

  /**
   * Every zone
   */
  private readonly zones: Zone[]

  /**
   * Next player id
   */
  private nextId: number

  /**
   * Shared by every connection
   * @param zones every zone
   */
  public constructor(zones: Zone[]) {
    super()

    this.zones = zones
    this.nextId = 0
  }

  /**
   * Puts the player in the first zone with room
   * @param context the player's context
   */
  public override channelActive(context: HandlerContext): void {
    let zone = this.zones.find(
      (zone: Zone): boolean => zone.players.size < Zone.capacity,
    )
    if (zone === undefined) {
      zone = new Zone()
      this.zones.push(zone)
    }

    const player: Player = { id: this.nextId++ & 0xffff, zone, x: 0, z: 0 }
    zone.group.add(context.channel)
    zone.players.add(player)
    context.channel.attributes.set<Player>(playerKey, player)
  }

  /**
   * Takes the player out again
   * @param context the player's context
   */
  public override channelInactive(context: HandlerContext): void {
    const player = context.channel.attributes.get<Player>(playerKey)

    player?.zone.players.delete(player)
  }

  /**
   * Moves the player by two float deltas
   * @param context the player's context
   * @param message one input frame
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    const player = context.channel.attributes.get<Player>(playerKey)
    if (player === null || !(message instanceof ByteBuf)) return
    if (message.readableBytes < 8) return

    player.x += GameHandler.clamp(message.readFloat32())
    player.z += GameHandler.clamp(message.readFloat32())
  }

  /**
   * Keeps a step within the speed limit
   * @param step what the client asked for
   */
  private static clamp(step: number): number {
    if (!Number.isFinite(step)) return 0

    return Math.max(-GameHandler.maxStep, Math.min(GameHandler.maxStep, step))
  }
}

const zones: Zone[] = []
const game = new GameHandler(zones)

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 1024,
          lengthFieldLength: 2,
          initialBytesToStrip: 2,
        }),
      )
      .addLast<GameHandler>('game', game)
  })
  .bind({ port: 7000 })

setInterval((): void => {
  for (const zone of zones) zone.broadcast()
}, 50)
```

Each `Zone` holds up to 50 players and a `ChannelGroup`, a set of channels you can send to in one call. Every 50 ms each zone packs its players into one snapshot and sends the same bytes to everyone in it.

One `GameHandler` is shared by every pipeline. It keeps each player in their channel's attributes under an `AttributeKey`. Netify removes a closed channel from the `ChannelGroup`, but the players set is yours, so `channelInactive` takes the player out.

`clamp` limits each step. The framer rejects oversized frames, but only your game knows how far a player can move. More checks are in [Safety limits](/scaling/safety).

`ChannelGroup.broadcast` skips the pipeline, so `Zone.broadcast` writes the `uint16` length prefix itself. The bytes are queued by reference. Don't change them after sending.

## Writes in a tick

Writes return nothing, so a tick to thousands of players creates no promises. Anything flushed from a timer goes out at the end of that event loop turn, as [How it works](/guide/how-it-works#writing) describes.

For bytes that are already encoded, `channel.send` writes to one socket and `ChannelGroup.broadcast` to a whole group, returning how many channels it reached. Pass a matcher like `ChannelGroup.except(channel)` to leave someone out. Both are under [broadcasting](/guide/how-it-works#broadcasting).

A failed write goes to `exceptionCaught`. The usual one is `QueueFullError`, when a channel has more than `maxPendingBytes` waiting. That's mostly a dead connection, and Netify closes the channel. Replies you write in `channelRead` go out in one write when the read ends.

Netify writes to each socket at most once per event loop turn. Set `flushDelay` in `childOptions` to hold writes a few milliseconds longer. You get fewer, bigger writes, and every message can wait up to that long.

## Packing state

```ts twoslash
import { BitReader, BitWriter, ByteBuf, Quantizer } from '@netifyjs/netify'

const position = new Quantizer({ min: -2048, max: 2048, bits: 20 })

const buffer = new BitWriter(ByteBuf.allocate(8))
  .write(position.encode(12.5), 20)
  .write(97, 7)
  .writeBoolean(true)
  .finish()

const reader = new BitReader(buffer)
const x = position.decode(reader.read(20))
const health = reader.read(7)
const crouching = reader.readBoolean()
```

Every byte in a snapshot goes to every player in the zone 20 times a second. A position on a 4 km map fits in 20 bits at about 4 mm a step, health from 0 to 100 in 7 bits, and a crouching flag in 1.

| Class       | What it does                                                                   |
| ----------- | ------------------------------------------------------------------------------ |
| `Quantizer` | Turns a float in a fixed range into an integer and back, clamping out of range |
| `BitWriter` | Packs fields of 1 to 32 bits into a `ByteBuf`. `finish` writes the last byte   |
| `BitReader` | Reads the fields back in the order you wrote them                              |

The three fields above take 4 bytes, against 6 as a `float32`, a `uint8` and a flag byte. The tick example packs each player into 7 bytes, so a full zone of 50 is a 354 byte frame.

## Picking a transport

| Your players                                         | Transport                                      | Why                                      |
| ---------------------------------------------------- | ---------------------------------------------- | ---------------------------------------- |
| In a browser                                         | [WebSocket](/transports/websocket) with topics | Browsers can't open raw sockets          |
| Native clients sending positions many times a second | [Reliable UDP](/transports/reliable)           | A lost packet doesn't hold up newer ones |
| Native clients in a slower game, or on good networks | [TCP](/transports/tcp) with a length framer    | The simplest of the three                |

The tick example uses TCP. On TCP one lost packet holds up every snapshot behind it until it's resent.

### Reliable UDP

```ts twoslash
import {
  InboundHandlerAdapter,
  ReliableBootstrap,
  ReliableMessage,
  type DatagramChannel,
  type HandlerContext,
  type LaneOptions,
  type ReliableHandler,
} from '@netifyjs/netify'

/**
 * Lane 0 for positions, lane 1 for chat and events
 */
const lanes: readonly LaneOptions[] = [
  { delivery: 'unreliable-sequenced' },
  { delivery: 'reliable-ordered' },
]

/**
 * Relays chat to every peer
 * @class
 */
class ChatHandler extends InboundHandlerAdapter<unknown> {
  /**
   * The reliable handler, set once bound
   */
  public reliable: ReliableHandler | null

  /**
   * Starts unbound
   */
  public constructor() {
    super()

    this.reliable = null
  }

  /**
   * Sends chat on to everyone
   * @param context unused
   * @param message a message from a player
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof ReliableMessage) || message.lane !== 1) return

    for (const peer of this.reliable?.peers ?? []) {
      peer.send(1, message.content.toUint8Array())
    }
  }
}

const chat = new ChatHandler()
const server = await new ReliableBootstrap()
  .options({ lanes, maxPeers: 1000 })
  .handler((channel: DatagramChannel): void => {
    channel.pipeline.addLast<ChatHandler>('chat', chat)
  })
  .bind({ port: 7777 })

chat.reliable = server.handler

setInterval((): void => {
  const snapshot = new Uint8Array(64)

  for (const peer of server.handler.peers) peer.send(0, snapshot)
}, 50)
```

Each connection has lanes with their own delivery rule. Positions go on `unreliable-sequenced`, which drops a snapshot that arrives after a newer one. Chat and events go on `reliable-ordered`. The client has to list the same lanes. Without a `lanes` option you get `reliable-ordered` on lane 0 and `unreliable` on lane 1.

`ReliableBootstrap.bind` returns the channel and the `ReliableHandler`, whose `peers` set can be your player list. The modes are under [Lanes](/transports/reliable#lanes). While you develop, the `simulate` option from [Testing with bad networks](/transports/reliable#testing-with-bad-networks) fakes loss and lag.

### WebSocket for browsers

```ts twoslash
import {
  ByteBuf,
  InboundHandlerAdapter,
  WebSocketBootstrap,
  WebSocketChannel,
  WebSocketHandshakeComplete,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Puts each player in zone 0
 * @class
 */
class ZoneHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Subscribes once the socket is up
   * @param context the player's context
   * @param event a user event
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (!(event instanceof WebSocketHandshakeComplete)) return
    if (context.channel instanceof WebSocketChannel) {
      context.channel.subscribe('zone:0')
    }
  }
}

const server = await new WebSocketBootstrap()
  .options({ path: '/play', maxPayloadLength: 4096 })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<ZoneHandler>('zone', new ZoneHandler())
  })
  .bind({ port: 8080 })

setInterval((): void => {
  const snapshot = ByteBuf.allocate(64)

  server.publish('zone:0', snapshot)
}, 50)
```

Zones become topics. Each socket subscribes to its zone, and the tick publishes one snapshot per topic. Bun copies it to every subscriber in native code. In the `fanout` benchmark that reached about 1.8M deliveries a second to a room of 1000.

`server.publish` reaches every subscriber, and `channel.publish` leaves out the sender. Bytes go out as binary messages and strings as text. There's more under [Rooms](/transports/websocket#rooms).

## Sharding zones across cores

With a few thousand players, the time goes on sending snapshots. Each player costs one socket write per tick, so 5000 players at 20 ticks make 100,000 writes a second. On the MMO benchmark one process took about 0.7 ms a tick and used just under half a core, more than half of it on those writes. Split into four shards (separate processes, each with part of the world), each used under 15% of a core.

A zone's `ChannelGroup` only holds channels in its own process, so a zone lives in one shard. Each shard gets its own port, a `ShardMap` decides who owns each zone, and your login or lobby service sends players to that port.

```ts twoslash
import {
  ServerBootstrap,
  ShardLink,
  ShardMap,
  type Channel,
} from '@netifyjs/netify'

const shards = new ShardMap({ count: 4, port: 7000 })
const link = await ShardLink.open()

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {})
  .bind({ port: shards.portOf(link.id) })
```

The `mmo` benchmark runs one process per shard on consecutive ports, with a slice of the clients on each. Messages between shards and moving players are on the [Sharding](/scaling/sharding) page.

Size zones by how far players can see. A tick costs roughly players times zone size. The number of shards then decides how many zones each core carries.

## Gateways

If the whole world needs to stay in one process, move the sockets out instead. With a `Gateway`, one process runs the game and the others hold the connections. Each tick the world publishes every zone's snapshot once, and each gateway writes it to its own players in that zone.

```ts twoslash
declare const snapshotOf: (zone: string) => Uint8Array
declare const zoneOf: (channel: Channel) => string
// ---cut---
import {
  Cluster,
  Gateway,
  ServerBootstrap,
  ShardLink,
  type Channel,
} from '@netifyjs/netify'

const link = await ShardLink.open()
const gateway = new Gateway(link)

if (link.id === 0) {
  setInterval((): void => {
    gateway.publish('forest', snapshotOf('forest'))
  }, 50)
} else {
  await new ServerBootstrap()
    .options({ reusePort: true })
    .childHandler((channel: Channel): void => {
      gateway.subscribe(channel, zoneOf(channel))
    })
    .bind({ port: 7000 })
}

Cluster.ready()
```

A player can subscribe to several topics, like their grid cell and the eight around it. Everything a gateway gets for one player in a tick still goes out in one write.

Start this layout with a [`Cluster`](/scaling/clustering). Worker 0 runs the world and listens on no port. The others share port 7000, so a zone's players spread over all the gateways. Gateways tell each other which topics they want, and `publish` only sends to those. `publish` copies the frame, so you can reuse your buffer straight away.

- Call `unsubscribe` when a player leaves a zone. Closed channels drop out by themselves.
- Each link can have one gateway. A second one replaces the first one's listener.
- `gateway.stats` counts topics, channels, publishes and deliveries.
- Snapshots skip the pipelines, as with `ChannelGroup.broadcast`. Add the length prefix yourself.

For input, have each gateway batch its players' moves and send them once per tick with `link.send(0, 'moves', batch)`. Don't forward each move as it arrives.

The `mmo:gateway` benchmark compares the two layouts at 20 ticks a second with zones of 50. Clients time each snapshot from the start of the tick until it arrives.

| Players | Layout               | Delivery, median | Delivery, p99 |
| ------- | -------------------- | ---------------- | ------------- |
| 5000    | One process          | 12 ms            | 25 ms         |
| 5000    | World and 4 gateways | 4 ms             | 8 ms          |
| 10000   | One process          | 31 ms            | 64 ms         |
| 10000   | World and 4 gateways | 9 ms             | 17 ms         |

One process kept up with its ticks at both sizes. With gateways the world process used 3 to 4% of a core. The load generator ran on the same machine.

## Next

- [Sharding](/scaling/sharding) to move players between shards
- [Clustering](/scaling/clustering) for running several processes on one port
- [Inspector](/production/inspector) to see your world and what each player is sent
- [A game loop](/tutorial/game) to build a small one step by step
