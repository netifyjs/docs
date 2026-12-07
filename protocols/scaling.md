---
title: Protocols across cores
description: 'Run SmartFox, Photon and your own protocols on every core with Cluster, shards, gateways and worker threads, with each zone living on one worker.'
---

# Across cores

A SmartFox, Photon or custom protocol server can run on every core of a machine, or across several machines, and your game code stays the same. The ready-made protocols work with any of Netify's layouts:

- a [`Cluster`](/scaling/clustering) of processes sharing a port
- [shards](/scaling/sharding), each with a port of its own
- a [`Gateway`](/scaling/games#gateways) that publishes room broadcasts once
- [`WorkerGroup`](/scaling/workers#workergroup) threads, and a [`WorkerPool`](/scaling/workers#workerpool) for slow jobs

Whichever you pick, the protocol gets a `ShardLink` to talk between workers. The layer underneath lives in `@netifyjs/protocol/scale`, and a protocol you wrote can use it as well.

## What happens to a session

Everyone in a zone shares its state: the rooms, their variables, who's online. Split that across workers and every change would need a lock or a copy. Each zone lives on one worker, and that worker runs all of its logic.

A client still connects to whichever worker the kernel hands it to. If it logs into a zone that lives somewhere else, its session moves there. The socket stays where it landed and that worker passes bytes back and forth over the link. Your handlers run on the zone's worker and see an ordinary `Session`, and the code is the same as on one process.

A broadcast to a room is encoded once. Each worker holding some of the room's sockets gets one copy and writes it to them.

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

Every worker gets the same config and works out from the zone names which zones are its own, and they all agree. `Zones.of` needs `setup` because a session that moves to a worker gets its pipeline there built with it.

SmartFoxServer 2X takes the same options. BlueBox polls and datagrams can land on any worker too, and `BlueBox.of` and `UdpGateway` need the `link` as well:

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

Bun can't share a UDP port between processes. Bind the datagram port on one worker and it passes each datagram on to the worker that owns the user.

## Photon under a cluster

Photon takes the link as `scaling.link` on `PhotonServer.of`. Each application's lobbies and each room live on one worker, and sessions move to them the same way. The options are listed in the [Photon guide](/protocols/photon#across-cores).

## Forgetting the link

A cluster worker that builds `Zones` without a `link` throws `Link is missing`. With no link, every worker would run its own copy of each zone, and two friends who joined the same room on different workers wouldn't see each other.

If you really want separate copies, pass `link: null`.

## Shards on their own ports

Under a plain cluster the kernel picks the worker for each connection. If you'd like each client to go straight to the worker that owns its zone, give every worker its own port with a [`ShardMap`](/scaling/sharding#finding-a-zone-s-shard) and pass it as `placement`.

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

A client that connects to the right port never crosses the link. The wrong port still works, and its session moves as it would on a shared port.

In the echo benchmark with eight zones on 4 workers, SmartFoxServer Pro delivers 4.4M messages a second this way against 3.7M on a shared port, and 2X goes from 2.7M to 3.1M. That's within a few percent of 4 processes with no link at all.

To place zones by hand, give `placement` a function from zone name to shard number.

## Gateways

With a [`Gateway`](/scaling/games#gateways), room broadcasts go out through topics. The zone's worker publishes the bytes once and every worker writes them to its own sockets in one go.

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

A password hash or a blocking database call stalls every user in the zone while it runs. Put it in a [`WorkerPool`](/scaling/workers#workerpool) and await it from the authenticator. The zone gets on with other users in the meantime.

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

A room's logic always runs on one core, and a session connected to another worker pays for a hop over the link. But the other workers take the socket writes off that core, and several busy zones spread across all of them. The table shows SmartFoxServer 2X chat deliveries a second on the benchmark machine, with 20 users a room and each client keeping 16 messages in flight.

| Layout                 | One room     | Four zones |
| ---------------------- | ------------ | ---------- |
| One process            | 4.0M         | 3.7M       |
| 4 workers              | 4.7M to 5.8M | 9.5M       |
| 4 workers with gateway | 5.1M to 5.8M | 10.2M      |

Keep a game with one zone on one process until that process is the bottleneck. With several busy zones, a cluster helps straight away.

## Your own protocol

The ready-made protocols are built on `Mesh`. It needs the link and a `Portable`, which handles the parts of a move only your protocol knows how to do.

| `Portable` member  | What it does                                                   |
| ------------------ | -------------------------------------------------------------- |
| `carry(channel)`   | Returns what a session knew before it moved                    |
| `adopt(channel)`   | Gives that back to the session on its new worker               |
| `retires(handler)` | Says which handlers stop on the worker the client connected to |
| `reach(channel)`   | Says how a session takes a broadcast                           |
| `encode(packet)`   | A packet as bytes every session can share, or null             |

`reach` says how a session takes a broadcast:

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

`topic` goes in front of every link topic the mesh uses and keeps two protocols on one link apart. `Layout.check` is the `Link is missing` check from earlier.

### Moving a session

A scope is whatever your protocol calls a zone or a room. When a packet asks to enter one, call `move` with the packet's bytes. If this worker owns the scope it resolves to false and you handle the packet here. If not, the session moves and the owner handles the same packet. When the scope is halfway through moving between workers, `move` waits for it to land first.

`PacketDispatcher` holds a session's later packets back while an async handler runs, which keeps them in order behind the move. If you call `move` from a handler of your own, call `channel.pauseReads()` before it and `channel.resumeReads()` once you're done.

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

To find where a scope lives without moving anything, use `mesh.owns(scope)` or `mesh.ownerOf(scope)`. `ownerOf` is null while the scope is moving, and `mesh.settled(scope)` waits up to 5 seconds for it to land. `mesh.frontOf(channel)` is the worker a session's client is connected to.

### What a moved session looks like

On the worker the client connected to, `move` takes every handler that `retires` picks out of the pipeline and adds a `TunnelRelay` at the end. Handlers left in front (an `IdleStateHandler`, say, or a WebSocket codec) keep working, and the relay passes on to the owner whatever comes through them.

On the owner, the session gets a plain `Channel` built with `setup`. Its transport is a `TunnelTransport`, and its outbound side comes from `TunnelOutbound.factory(sink)`, which hands each frame back towards the client. Your codec writes into it as it would into a socket, `DirectWriter` included. `adopt` runs straight after `setup`, and then the channel reads the bytes you gave `move`.

`session.moved` is true on that channel. The dispatcher doesn't fire `Opened` for it, because that happened where the client connected. `Closed` does fire, once the client hangs up or the session ends. Frames for clients on another worker are batched per worker and cross the link at the end of the turn.

### Broadcasting

`mesh.fanout.spread(channels, packet)` sends a packet to a list of sessions wherever their sockets are, encoded once where `reach` allows. `fanout.join(channel, topic)` and `fanout.leave` add and remove a session on a named topic. If the mesh has a gateway, that's what it publishes to.

### Asking other workers

`mesh.courier.answer(name, responder)` answers a question and `courier.ask(shard, name, data)` asks one worker. To find a user who could be on any worker, `courier.seek(name, data)` asks all of them and gives back the first real answer along with the shard it came from.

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

With a port per worker, you can also tell a client to reconnect to the owner's port and leave its session where it is. `Handoff.of<S>(Courier.of(link, 'chat:handoff'))` holds a player's state on the link while they reconnect. Give it its own courier on a topic nothing else uses.

- `await handoff.depart(shard, key, state)` stores the state for `shard` and gives the token to hand the client, or null if that worker is down.
- `await handoff.arrive(key)` on the new worker takes the state back, or null.
- `handoff.tokenOf(key)` is the token a player was given.

If a player never arrives, their key and state go to the function you passed as the second argument to `Handoff.of`.

Call `await mesh.shutdown()` before the link closes.

## Adding and removing shards

With [discovery](/scaling/membership), shards can join and leave while the server runs. Scopes then live in [slots](/scaling/membership#slots) that move between shards, and the players inside a scope move with it. Their sockets stay where they are, and the bytes go to the scope's new shard from then on.

The SmartFox and Photon servers already do this. With a dynamic link, SmartFox zones and Photon applications and rooms move on their own. On fixed shards they stay on the shard their name hashes to, as before. Pass `slots` to `Zones.of`, or to Photon's `scaling` config, and they move and balance there too. A fixed placement rule and `slots` can't be used together.

A SmartFox 2X zone can only move if everything in its user properties can travel. Plain values, arrays, maps and sets always can. If you keep your own classes in there, list them in the `properties` option with `PropertyType.of` and the zone can pack and rebuild them. A zone holding a class you didn't list stays where it is.

Before you stop a shard, call `await zones.drain()`, or `await server.drain()` for Photon. It waits up to 30 seconds by default, and you can pass your own limit in milliseconds.

### Moving your own scopes

For a protocol of your own, give the mesh a `keeper`. It's a `ScopeKeeper`, which packs a scope's state into bytes and rebuilds it on another shard.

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

`ShardSlots.slotOf(room)` gives a room's slot. `pack` gets the scope's live sessions in a fixed order, and `unpack` gets the same sessions in the same order on the new shard, already set up with your pipeline and `adopt`. Anything a session carries on its own, like a login, travels through `carry` and `adopt` as it does for a moved session.

Pass the keeper to `Mesh.of` along with `setup`, and leave `placement` out. A fixed `placement` and a keeper can't be used together.

A keeper has to follow these rules, or items and rooms can end up on two shards.

- `pack` has to cover everything the scope owns. A player shouldn't be able to tell their room moved.
- `unpack` checks everything before it changes anything, and throws to turn the move down. The scope then carries on where it was.
- `forget` lets go without telling anyone. The old shard's handlers still see the moved sessions close, and they mustn't announce that anyone left.
- Once `pack` has run, the scope mustn't change on the old shard. If a handler awaits something, like a password check, look at `mesh.owns(scope)` again before it changes the scope.
- If a scope is halfway through something, give the keeper an `isBusy(scope, sessions)` that returns true. The move waits and tries again shortly. Sessions with paused reads count as busy already.

`mesh.drain()` sends every scope this shard serves to the others. Call it before `mesh.shutdown()` and the scopes carry on elsewhere with their state. Players whose sockets are on the stopping shard still lose their connection, but they log back in to a scope that's still there.

## Across machines

Only the link crosses machines. Give `ShardLink.open` its [`peers` and a `secret`](/scaling/sharding#across-machines) and the protocol doesn't need to change.

## Next

- [Clustering](/scaling/clustering): starting and stopping workers
- [Sharding](/scaling/sharding): links, placement and handoffs in more depth
