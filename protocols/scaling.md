---
title: Protocols across cores
description: 'Run SmartFox, Photon and your own protocols on every core with Cluster, shards, gateways and worker threads, with each zone living on one worker.'
---

# Across cores

SmartFox, Photon and custom protocol servers run on every core or across machines with the same game code. They work with any of Netify's layouts:

- a [`Cluster`](/scaling/clustering) of processes sharing a port
- [shards](/scaling/sharding), each with a port of its own
- a [`Gateway`](/scaling/games#gateways) that publishes room broadcasts once
- [`WorkerGroup`](/scaling/workers#workergroup) threads, and a [`WorkerPool`](/scaling/workers#workerpool) for slow jobs

Workers talk over a `ShardLink`. The layer underneath is `@netifyjs/protocol/scale`, and your own protocol can use it too.

## What happens to a session

Each zone lives on one worker, which runs all its logic.

A client connects to whichever worker the kernel picks. If its zone lives elsewhere, its session moves there. The socket stays put and its worker relays bytes over the link. Your handlers see an ordinary `Session`.

A room broadcast is encoded once. Each worker holding some of the room's sockets gets one copy.

## SmartFox under a cluster

Open a link in the worker and pass it to `Zones.of`.

::: code-group

```ts twoslash [main.ts]
import { Cluster } from '@netifyjs/netify'

const cluster = new Cluster({
  script: `${import.meta.dir}/server.ts`,
}).start()

process.on('SIGINT', (): void => {
  void cluster.stop()
})

await cluster.whenReady()
```

```ts twoslash [server.ts]
import {
  Cluster,
  ServerBootstrap,
  ShardLink,
  type Channel,
} from '@netifyjs/netify'
import { PacketDispatcher } from '@netifyjs/protocol'
import {
  SmartFoxPro,
  type SmartFoxProCodec,
  type User,
  Zones,
} from '@netifyjs/protocol/smartfox/pro'

const smartfox = SmartFoxPro.server()
const dispatcher = PacketDispatcher.of<User>()

/**
 * Builds a client's pipeline
 * @param channel the new connection
 */
const setup = (channel: Channel): void => {
  channel.pipeline
    .addLast<SmartFoxProCodec>('smartfox', smartfox.codec())
    .addLast<PacketDispatcher<User>>('game', dispatcher)
}

const link = await ShardLink.open()

const zones = Zones.of(
  smartfox,
  {
    game: { rooms: [{ name: 'Square', maxUsers: 50 }] },
    chat: { rooms: [{ name: 'Lounge', maxUsers: 200 }] },
  },
  { link, setup },
)

zones.serve(dispatcher)

const server = await new ServerBootstrap()
  .options({ reusePort: true })
  .childHandler(setup)
  .bind({ port: 9339 })

Cluster.onStop(async (): Promise<void> => {
  const closing = server.shutdownGracefully(5000)
  await zones.shutdown()
  await closing
  await link.close()
})

Cluster.ready()
```

:::

Every worker gets the same config and works out its own zones from their names. `Zones.of` needs `setup` to build moved sessions.

2X takes the same options. `BlueBox.of` and `UdpGateway` need the `link` too:

```ts twoslash
import { type Channel, type ShardLink } from '@netifyjs/netify'
import {
  BlueBox,
  type SmartFox2X,
  UdpGateway,
  Zones,
  type ZonesConfig,
} from '@netifyjs/protocol/smartfox/x2'

declare const smartfox: SmartFox2X
declare const config: ZonesConfig
declare const link: ShardLink
declare const setup: (channel: Channel) => void
// ---cut---
const zones = Zones.of(smartfox, config, { link, setup })
const bluebox = BlueBox.of({ setup, link })
const udp = new UdpGateway(smartfox, zones, { link })
```

Bun can't share a UDP port between processes. Bind it on one worker and it passes datagrams to the user's worker.

## Photon under a cluster

Photon takes it as `scaling.link` on `PhotonServer.of`. Each application's lobbies and each room live on one worker. The options are in the [Photon guide](/protocols/photon#across-cores).

## Forgetting the link

A cluster worker that builds `Zones` without a `link` throws `Link is missing`. Without one, each worker would run its own copy of every zone.

For separate copies, pass `link: null`.

## Shards on their own ports

To send clients straight to their zone's worker, give each worker its own port with a [`ShardMap`](/scaling/sharding#finding-a-zone-s-shard) and pass it as `placement`.

```ts twoslash
import {
  ServerBootstrap,
  ShardMap,
  type Channel,
  type ShardLink,
} from '@netifyjs/netify'
import {
  type SmartFoxPro,
  Zones,
  type ZonesConfig,
} from '@netifyjs/protocol/smartfox/pro'

declare const smartfox: SmartFoxPro
declare const config: ZonesConfig
declare const link: ShardLink
declare const setup: (channel: Channel) => void
// ---cut---
const shards = new ShardMap({ count: link.count, port: 9339 })

const zones = Zones.of(smartfox, config, { link, setup, placement: shards })

await new ServerBootstrap()
  .childHandler(setup)
  .bind({ port: shards.portOf(link.id) })
```

The right port never crosses the link. The wrong port still works, with the session moving.

With eight zones on 4 workers, the echo benchmark goes from 3.7M to 4.4M messages a second for Pro and 2.7M to 3.1M for 2X.

To place zones by hand, give `placement` a function from zone name to shard number.

## Gateways

With a [`Gateway`](/scaling/games#gateways), the zone's worker publishes room broadcasts once to a topic.

```ts twoslash
import { Gateway, type Channel, type ShardLink } from '@netifyjs/netify'
import {
  type SmartFoxPro,
  Zones,
  type ZonesConfig,
} from '@netifyjs/protocol/smartfox/pro'

declare const smartfox: SmartFoxPro
declare const config: ZonesConfig
declare const link: ShardLink
declare const setup: (channel: Channel) => void
// ---cut---
const gateway = new Gateway(link)

const zones = Zones.of(smartfox, config, { link, setup, gateway })
```

Close it in `Cluster.onStop`, after the zones.

## Slow work

A password hash or blocking call stalls the whole zone. Put it in a [`WorkerPool`](/scaling/workers#workerpool) and await it from the authenticator.

```ts twoslash
import { WorkerPool } from '@netifyjs/netify'
import {
  type LoginAttempt,
  LoginVerdict,
} from '@netifyjs/protocol/smartfox/pro'
// ---cut---
const passwords = new WorkerPool<string, string>({
  script: `${import.meta.dir}/passwords.ts`,
})

const authenticator = async (attempt: LoginAttempt): Promise<LoginVerdict> =>
  attempt.matches(await passwords.run(attempt.name))
    ? LoginVerdict.accept(attempt.name)
    : LoginVerdict.refuse('Password is wrong')
```

## What it costs

A room runs on one core, and sessions on other workers pay a hop over the link. Other workers take the socket writes, and busy zones spread out. SmartFoxServer 2X chat deliveries a second, 20 users a room, 16 messages in flight:

| Layout                 | One room     | Four zones |
| ---------------------- | ------------ | ---------- |
| One process            | 4.0M         | 3.7M       |
| 4 workers              | 4.7M to 5.8M | 9.5M       |
| 4 workers with gateway | 5.1M to 5.8M | 10.2M      |

Keep a one-zone game on one process until it's the bottleneck. Several busy zones gain from a cluster straight away.

## Your own protocol

The ready-made protocols are built on `Mesh`. It needs the link and a `Portable` for the protocol-specific parts of a move.

| `Portable` member  | What it does                                                   |
| ------------------ | -------------------------------------------------------------- |
| `carry(channel)`   | Returns what a session knew before it moved                    |
| `adopt(channel)`   | Gives that back to the session on its new worker               |
| `retires(handler)` | Says which handlers stop on the worker the client connected to |
| `reach(channel)`   | Says how a session takes a broadcast                           |
| `encode(packet)`   | A packet as bytes every session can share, or null             |

`reach` takes one of these:

| `reach`      | What the session gets                                                         |
| ------------ | ----------------------------------------------------------------------------- |
| `'socket'`   | The shared bytes through `channel.send`, skipping its handlers                |
| `'pipeline'` | The shared bytes as a `ByteBuf` through its handlers, like a WebSocket framer |
| `'packet'`   | The packet itself through `writeAndFlush`, encoded for that session alone     |

```ts twoslash
import {
  PacketCodec,
  PacketDispatcher,
  Protocol,
  Session,
} from '@netifyjs/protocol'

type Player = { readonly name: string }
declare class ChatCodec extends PacketCodec<object> {
  public constructor(protocol: ChatProtocol)
  protected decode(): void
}
declare class ChatProtocol extends Protocol {
  public constructor()
  public codec(): ChatCodec
  public encode(packet: unknown): Uint8Array | null
}
declare const protocol: ChatProtocol
declare const setup: (channel: Channel) => void
// ---cut---
import { ShardLink, type Channel, type ChannelHandler } from '@netifyjs/netify'
import {
  Layout,
  Mesh,
  type Portable,
  type Reach,
} from '@netifyjs/protocol/scale'

/**
 * Lets chat sessions live on another worker
 * @class
 */
class ChatPortable implements Portable<string> {
  /**
   * Knows the wire format
   */
  private readonly protocol: ChatProtocol

  /**
   * @param protocol knows the wire format
   */
  public constructor(protocol: ChatProtocol) {
    this.protocol = protocol
  }

  /**
   * The name a session logged in under
   * @param channel the connection that's moving
   */
  public carry(channel: Channel): string {
    return Session.of<Player>(channel).user?.name ?? ''
  }

  /**
   * Logs a moved session back in
   * @param channel the connection on its new worker
   * @param name what carry returned
   */
  public adopt(channel: Channel, name: string): void {
    if (name !== '') Session.of<Player>(channel).user = { name }
  }

  /**
   * Whether a handler stops once the session moved
   * @param handler one of the connection's handlers
   */
  public retires(handler: ChannelHandler): boolean {
    return handler instanceof ChatCodec || handler instanceof PacketDispatcher
  }

  /**
   * Frames are the same for everyone
   */
  public reach(): Reach {
    return 'socket'
  }

  /**
   * A packet as one frame, or null
   * @param packet what's being broadcast
   */
  public encode(packet: unknown): Uint8Array | null {
    return this.protocol.encode(packet)
  }
}

const link = await ShardLink.open()
Layout.check(link)

const mesh = Mesh.of<string>({
  link,
  topic: 'chat',
  portable: new ChatPortable(protocol),
  setup,
})
```

`topic` prefixes the mesh's link topics, keeping protocols on one link apart. `Layout.check` is the `Link is missing` check.

### Moving a session

A scope is your protocol's zone or room. When a packet enters one, call `move` with the packet's bytes. It resolves to false if this worker owns the scope. Otherwise the session moves and the owner handles the packet. A scope that's mid-move is waited for.

`PacketDispatcher` keeps later packets in order behind the move. From your own handler, call `channel.pauseReads()` before `move` and `channel.resumeReads()` after.

```ts twoslash
import { type Session, on } from '@netifyjs/protocol'
import { type Mesh } from '@netifyjs/protocol/scale'

type Player = { readonly name: string }
declare class Join {
  public readonly room: string
  private constructor()
}
declare const protocol: { encode(packet: unknown): Uint8Array | null }

class Rooms {
  private readonly protocol = protocol
  declare private readonly mesh: Mesh<string>
  private enter(session: Session<Player>, room: string): void {}
  // ---cut---
  @on<Join>(Join)
  public async join(session: Session<Player>, packet: Join): Promise<void> {
    const bytes = this.protocol.encode(packet)
    if (bytes === null) return
    if (await this.mesh.move(session.channel, packet.room, bytes)) return

    this.enter(session, packet.room)
  }
  // ---cut-after---
}
```

`mesh.owns(scope)` and `mesh.ownerOf(scope)` find a scope without moving. `ownerOf` is null mid-move, and `mesh.settled(scope)` waits up to 5 seconds. `mesh.frontOf(channel)` is the worker the client is connected to.

### What a moved session looks like

On the client's worker, `move` removes the handlers `retires` picks and adds a `TunnelRelay`. Handlers left in front, like a WebSocket codec, keep working.

On the owner, the session gets a `Channel` built with `setup`, on a `TunnelTransport`. `TunnelOutbound.factory(sink)` sends frames back towards the client, and your codec writes to it like a socket, `DirectWriter` included. `adopt` runs after `setup`, then the channel reads the bytes you gave `move`.

`session.moved` is true there. `Opened` doesn't fire, and `Closed` fires when the session ends. Frames are batched per worker and cross the link at the end of the turn.

### Broadcasting

`mesh.fanout.spread(channels, packet)` sends to sessions wherever their sockets are, encoded once where `reach` allows. `fanout.join(channel, topic)` and `fanout.leave` manage named topics, published through the gateway if there is one.

### Asking other workers

`mesh.courier.answer(name, responder)` answers a question and `courier.ask(shard, name, data)` asks one worker. `courier.seek(name, data)` asks them all and returns the first real answer with its shard.

```ts twoslash
import { type Mesh } from '@netifyjs/protocol/scale'

declare const mesh: Mesh<string>
declare const rooms: { roomOf(name: string): string | null }
// ---cut---
mesh.courier.answer('who', (name: unknown): string | null =>
  rooms.roomOf(name as string),
)

const found = await mesh.courier.seek<string>('who', 'ada')
```

### Sending a player to another worker

With a port per worker, a client can reconnect to the owner's port instead. `Handoff.of<S>(Courier.of(link, 'chat:handoff'))` holds its state meanwhile. Give it a courier on a topic of its own.

- `await handoff.depart(shard, key, state)` stores the state for `shard` and gives the token to hand the client, or null if that worker is down.
- `await handoff.arrive(key)` on the new worker takes the state back, or null.
- `handoff.tokenOf(key)` is the token a player was given.

If a player never arrives, the key and state go to the second argument of `Handoff.of`.

Call `await mesh.shutdown()` before the link closes.

## Adding and removing shards

With [discovery](/scaling/membership), shards join and leave while running. Scopes live in [slots](/scaling/membership#slots) that move between shards with their players. Sockets stay put.

With a dynamic link, SmartFox zones and Photon applications and rooms move on their own. On fixed shards they stay where their name hashes, unless you pass `slots` to `Zones.of` or Photon's `scaling`. A fixed placement rule and `slots` can't be used together.

A 2X zone only moves if its user properties can travel. Plain values, arrays, maps and sets can. List your own classes in `properties` with `PropertyType.of`. A zone holding an unlisted class stays put.

Before stopping a shard, call `await zones.drain()`, or `await server.drain()` for Photon. It waits up to 30 seconds, or a limit in milliseconds you pass.

### Moving your own scopes

Give the mesh a `keeper`, a `ScopeKeeper` that packs a scope's state into bytes and rebuilds it on another shard.

```ts twoslash
import { type Channel } from '@netifyjs/netify'
import { type ScopeKeeper } from '@netifyjs/protocol/scale'

type Room = { readonly players: Channel[]; topic: string }

declare const rooms: Map<string, Room>
declare const slotOf: (room: string) => number
// ---cut---
const keeper: ScopeKeeper = {
  scopesIn: (slot: number): string[] =>
    [...rooms.keys()].filter((room: string): boolean => slotOf(room) === slot),
  sessionsOf: (room: string): readonly Channel[] =>
    rooms.get(room)?.players ?? [],
  pack: (room: string): Uint8Array =>
    new TextEncoder().encode(rooms.get(room)?.topic ?? ''),
  unpack: (
    room: string,
    bytes: Uint8Array,
    players: readonly Channel[],
  ): void => {
    rooms.set(room, {
      players: [...players],
      topic: new TextDecoder().decode(bytes),
    })
  },
  forget: (room: string): void => {
    rooms.delete(room)
  },
}
```

`ShardSlots.slotOf(room)` gives a room's slot. `pack` gets the live sessions in a fixed order, and `unpack` gets them in the same order on the new shard, already set up with your pipeline and `adopt`. Per-session state like a login travels through `carry` and `adopt`.

Pass the keeper to `Mesh.of` with `setup`. It can't be used with a fixed `placement`.

Break these rules and items and rooms can end up on two shards:

- `pack` covers everything the scope owns.
- `unpack` checks everything before changing anything, and throws to refuse the move. The scope stays where it was.
- `forget` lets go silently. The old shard's handlers still see moved sessions close, and mustn't announce anyone left.
- After `pack`, the scope mustn't change on the old shard. A handler that awaits, like a password check, checks `mesh.owns(scope)` again first.
- `isBusy(scope, sessions)` returning true makes the move wait and retry. Sessions with paused reads already count as busy.

`mesh.drain()` sends this shard's scopes to the others. Call it before `mesh.shutdown()`. Players with sockets on the stopping shard still drop, but log back in to a scope that's still there.

## Across machines

Only the link crosses machines. Give `ShardLink.open` its [`peers` and a `secret`](/scaling/sharding#across-machines).

## Next

- [Clustering](/scaling/clustering): starting and stopping workers
- [Sharding](/scaling/sharding): links, placement and handoffs in more depth
