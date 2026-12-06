---
title: Game servers in JavaScript
description: 'Build a multiplayer game server on Bun with Netify. The tick loop, broadcasts, packed state, picking a transport and sharding zones.'
---

# Game servers

Most real-time game servers run the same loop. When a player sends input, like a move or a jump, the server applies it to the world straight away. Separately, a timer fires 20 or 30 times a second, and on each of those ticks the server tells every player what changed in the part of the world they can see. Handling input costs very little, and it's the work in the tick that decides how many players one server can carry.

The examples follow the `mmo` server in [netifyjs/benchmarks](https://github.com/netifyjs/benchmarks), which runs 5000 players in zones of 50 at 20 ticks a second.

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

The world is split into zones of up to 50 players, since nobody needs to hear about someone on the far side of the map. Each `Zone` keeps a `ChannelGroup` (a set of channels you can send to in one call) alongside its own set of players. Every 50 ms the timer at the bottom asks each zone to pack all its players into one snapshot, and the zone sends those same bytes to everyone in it.

There's a single `GameHandler` shared by every connection's pipeline. It stores each player in their channel's attributes, which is per-connection storage you read and write with an `AttributeKey`. When a connection closes, Netify removes its channel from the `ChannelGroup`. The players set belongs to your code, though, and `channelInactive` has to take the player out of it.

Before any input moves a player, `clamp` limits the step to what's allowed. The framer at the front of the pipeline already rejects frames that are too big, but only your game knows how far a player can move in one go. Other checks worth adding are in [Safety limits](/scaling/safety).

`ChannelGroup.broadcast` sends finished bytes straight to each socket and skips the pipeline. No encoders run, and `Zone.broadcast` has to write the `uint16` length prefix itself for the client's framer to find where each snapshot ends. The bytes are queued by reference, so don't change them after you've sent them.

## Writes in a tick

Writes don't return anything, and a tick can send to thousands of players without creating a promise for each one. Anything you flush from a timer goes out together at the end of that turn of the event loop, as described in [How it works](/guide/how-it-works#writing).

When the bytes are already encoded there are two shortcuts, both described under [broadcasting](/guide/how-it-works#broadcasting). `channel.send` writes them straight to one socket, and `ChannelGroup.broadcast` sends them to a whole group and returns how many channels it reached. To leave someone out, like the player who sent a chat message, pass a matcher such as `ChannelGroup.except(channel)`.

If a write fails, the error goes to `exceptionCaught`. The one you're likely to see is `QueueFullError`, raised when a channel has more than `maxPendingBytes` waiting to go out. Usually that's a player whose connection has died, and Netify closes the channel. Replies you write in `channelRead` go out in one write when the read ends.

With thousands of players, most of a server's time goes on socket writes. Netify already writes to each socket at most once per turn of the event loop. Set `flushDelay` in `childOptions` and it holds writes a few milliseconds longer. You get fewer, bigger writes, but every message can wait up to that long.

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

Keep snapshots small. Every byte in one goes to every player in the zone, 20 times a second. Most game state doesn't need whole bytes. A position on a 4 km map fits in 20 bits if a step of about 4 mm is precise enough, health from 0 to 100 fits in 7 bits, and a crouching flag needs 1.

Three classes help with this:

- `Quantizer` turns a float in a fixed range into an integer and back, clamping anything outside the range.
- `BitWriter` packs fields of 1 to 32 bits into a `ByteBuf`. Call `finish` at the end to write out the last partly filled byte.
- `BitReader` reads the fields back, in the same order you wrote them.

Packed like this, the three fields above take 4 bytes on the wire, against 6 as a `float32`, a `uint8` and a flag byte. The zone snapshot in the tick example packs each player into 7 bytes, which makes a full zone of 50 a 354 byte frame.

## Picking a transport

| Your players                                         | Transport                                      | Why                                      |
| ---------------------------------------------------- | ---------------------------------------------- | ---------------------------------------- |
| In a browser                                         | [WebSocket](/transports/websocket) with topics | Browsers can't open raw sockets          |
| Native clients sending positions many times a second | [Reliable UDP](/transports/reliable)           | A lost packet doesn't hold up newer ones |
| Native clients in a slower game, or on good networks | [TCP](/transports/tcp) with a length framer    | The simplest of the three                |

TCP is what the tick example uses. Its weakness is that when one packet is lost, every snapshot behind it waits until that packet has been resent, and by the time they arrive they're out of date. In a slow-paced game, or on a good network, that rarely matters.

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

Reliable UDP splits each connection into lanes, and every lane has its own delivery rule. Positions go on an `unreliable-sequenced` lane, which throws away any snapshot that turns up after a newer one. Chat and game events go on a `reliable-ordered` lane, where every message arrives in order. The client has to list the same lanes. Without a `lanes` option you'd get `reliable-ordered` on lane 0 and `unreliable` on lane 1.

`ReliableBootstrap.bind` returns the channel along with the `ReliableHandler`, and the handler's `peers` set can serve as your player list. Each delivery mode is described under [Lanes](/transports/reliable#lanes). While you develop, the `simulate` option from [Testing with bad networks](/transports/reliable#testing-with-bad-networks) fakes loss and lag.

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

With WebSocket, zones become topics. Each socket subscribes to its zone's topic, and the tick publishes one snapshot per topic. Bun then copies it to every subscriber in native code, without calling into JavaScript once per socket. In the `fanout` benchmark that reached about 1.8M deliveries a second to a room of 1000.

`server.publish` reaches every subscriber, while `channel.publish` leaves out the sender (usually what you want for chat). Bytes go out as binary messages and strings as text. There's more on topics under [Rooms](/transports/websocket#rooms).

## Sharding zones across cores

Once a server has a few thousand players, its time goes on sending snapshots rather than building them. Every player costs one socket write per tick. At 20 ticks a second, 5000 players make 100,000 writes a second. On the MMO benchmark, a single process got through each tick in about 0.7 ms but used a little over half a core doing it, and more than half of that was those writes. Faster JavaScript wouldn't change much, but more cores do. With the work split into four shards (separate processes, each running part of the world), each one used under 20% of a core.

A zone has to live in one process, because its `ChannelGroup` only holds that process's channels. If every shard listened on the same port, a zone's players would end up scattered across shards. So each shard gets its own port instead. A `ShardMap` decides which shard owns each zone, and your login or lobby service sends each player to that shard's port.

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

The `mmo` benchmark is set up like this, with one process per shard on consecutive ports and a slice of the clients pointed at each. Messages between shards and moving players from one shard to another are on the [Sharding](/scaling/sharding) page.

Size your zones by how far players can see. Smaller zones keep both the snapshots and the tick small, because a tick costs roughly the number of players times the zone size. Once zones are the right size, the number of shards decides how many zones each core carries.

## Gateways

Sharding splits the world into pieces. If your game needs the whole world in one process, you can move the sockets out instead. With a `Gateway`, one process runs the game and the others hold the player connections. On each tick the world publishes every zone's snapshot once, and each gateway writes it to whichever of its own players are in that zone.

```ts twoslash
import {
  Cluster,
  Gateway,
  ServerBootstrap,
  ShardLink,
  type Channel,
} from '@netifyjs/netify'

declare const snapshotOf: (zone: string) => Uint8Array
declare const zoneOf: (channel: Channel) => string
// ---cut---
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

A player can subscribe to several topics at once, like their own grid cell plus the eight around it, and everything a gateway gets for one player in a tick still goes out in a single write.

You start this layout with a [`Cluster`](/scaling/clustering). Worker 0 runs the world and doesn't listen on any port. The other workers share port 7000, and a zone's players end up spread over all the gateways. That's fine, because gateways tell each other which topics they have subscribers for, and `publish` only sends to the gateways that want each one. `publish` also copies the frame, so you can reuse your buffer straight away.

A few more things to know:

- Call `unsubscribe` when a player moves out of a zone. Closed channels drop out by themselves.
- Each link can have one gateway. A second one replaces the first one's listener.
- `gateway.stats` counts topics, channels, publishes and deliveries.
- Snapshots skip the pipelines, the same as with `ChannelGroup.broadcast`. Add the length prefix yourself.

Input flows the other way. Don't forward every move to the world as it arrives. Have each gateway collect its players' moves and send them as one batch per tick with `link.send(0, 'moves', batch)`, which costs far less than a message per input.

The `mmo:gateway` benchmark compares the two layouts at 20 ticks a second with zones of 50. Its clients time each snapshot from the start of the tick until it arrives.

| Players | Layout               | Delivery, median | Delivery, p99 |
| ------- | -------------------- | ---------------- | ------------- |
| 5000    | One process          | 14 ms            | 30 ms         |
| 5000    | World and 4 gateways | 5 ms             | 10 ms         |
| 10000   | One process          | 36 ms            | 71 ms         |
| 10000   | World and 4 gateways | 10 ms            | 21 ms         |

A single process kept up with its ticks at both sizes, but snapshots took about three times as long to reach players. With gateways, the world process used only 3 to 5% of a core. The load generator ran on the same machine.

## Next

- [Sharding](/scaling/sharding) to move players between shards
- [Clustering](/scaling/clustering) for running several processes on one port
- [A game loop](/tutorial/game) to build a small one step by step
