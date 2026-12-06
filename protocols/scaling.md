---
title: Protocols across cores
description: 'Run SmartFox, Photon and your own protocols under Cluster, shards, gateways and worker threads. Each zone lives on one worker and clients can connect to any of them.'
---

# Across cores

Every ready-made protocol runs under each layout Netify has: a [`Cluster`](/scaling/clustering) sharing a port, [shards](/scaling/sharding) on their own ports, a [`Gateway`](/scaling/games#gateways), [`WorkerGroup`](/scaling/workers#workergroup) threads, and a [`WorkerPool`](/scaling/workers#workerpool) for slow jobs. You give the protocol a `ShardLink`. The same layer is in `@netifyjs/protocol/scale` for a protocol you wrote.

## What happens to a session

A zone has state every user in it shares: rooms, variables, who's online. Splitting that across workers would mean locking or copying it on every change. Each zone lives on one worker, and that worker runs all of its logic.

A client still connects to whichever worker the kernel picks. When it logs into a zone that lives elsewhere, the session moves. The socket stays where it landed and that worker passes bytes back and forth over the link. Your handlers run on the zone's worker and see an ordinary `Session`.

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

Every worker gets the same config. Each one works out which zones are its own from the zone names, and they all agree. `setup` is what a moved session's pipeline is built with on the worker it moves to, which is why it's passed in.

SmartFoxServer 2X takes the same options. Give `link` to `BlueBox.of` and `UdpGateway` as well, since polls and datagrams can land on any worker too:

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

Bun can't share a UDP port between processes. Bind the datagram port on one worker, and it passes each datagram to the worker that owns the user.

## Photon under a cluster

Photon takes the link as `scaling.link` on `PhotonServer.of`. Applications and rooms each live on one worker, and sessions move to them the same way. [Photon](/protocols/photon#across-cores) has the options.

## Forgetting the link

A cluster worker that builds `Zones` without a `link` throws `Link is missing`. Without one, every worker would run its own copy of each zone and two friends in the same room wouldn't see each other.

If separate copies are what you want, say so with `link: null`.

## Shards on their own ports

Under a plain cluster the kernel picks the worker. If you'd rather send each client straight to the worker that owns its zone, give every worker its own port with a [`ShardMap`](/scaling/sharding#finding-a-zone-s-shard) and pass it as `placement`.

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

A client that connects to the right port never crosses the link. One that picks the wrong port still works, and its session moves like before.

Skipping the link pays off. In the echo benchmark with eight zones on 4 workers, SmartFoxServer Pro delivers 4.4M messages a second this way against 3.7M on a shared port, and 2X goes from 2.7M to 3.1M. That's within a few percent of 4 processes with no link at all.

`placement` also takes a function from zone name to shard number if you want to place zones by hand.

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

A password hash or a database call that blocks shouldn't run on the worker that owns a zone. Put it in a [`WorkerPool`](/scaling/workers#workerpool) and await it from the authenticator. The zone carries on with other users while the job is out.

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

A room's logic runs on one core, and a session connected to another worker pays for a hop over the link. The other workers still take the socket writes off that core, and several zones spread out fully. These are SmartFoxServer 2X chat deliveries a second on the benchmark machine, with 20 users a room and each client keeping 16 messages in flight.

| Layout                 | One room     | Four zones |
| ---------------------- | ------------ | ---------- |
| One process            | 4.0M         | 3.7M       |
| 4 workers              | 4.7M to 5.8M | 9.5M       |
| 4 workers with gateway | 5.1M to 5.8M | 10.2M      |

If your whole game is one zone, stay on one process until it's the bottleneck. If it has several busy zones, a cluster helps straight away.

## Your own protocol

`Mesh` is the layer the ready-made protocols sit on. It needs the link and a `Portable`, which is your protocol's side of a move.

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

`topic` goes in front of every link topic the mesh uses, which keeps two protocols on one link apart. `Layout.check` is the `Link is missing` check from above.

### Moving a session

When a packet asks to enter a scope, which is whatever your protocol calls a zone or a room, call `move` with the packet's bytes. It returns false if this worker owns the scope, and you handle the packet here. Otherwise the session moves and the owner gets the same packet to handle.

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
  public join(session: Session<Player>, packet: Join): void {
    const bytes = this.protocol.encode(packet)
    if (bytes !== null && this.mesh.move(session.channel, packet.room, bytes))
      return

    this.enter(session, packet.room)
  }
  // ---cut-after---
}
```

`mesh.owns(scope)` and `mesh.ownerOf(scope)` tell you where a scope lives without moving anything. `mesh.frontOf(channel)` is the worker a session's client is connected to.

### What a moved session looks like

On the worker the client connected to, `move` takes every handler `retires` picks out of the pipeline and adds a `TunnelRelay` at the end. The handlers left in front, like an `IdleStateHandler` or a WebSocket codec, keep working. The relay passes the bytes that come through to the owner.

On the owner, the session gets a plain `Channel` built with `setup`. Its transport is a `TunnelTransport` and its outbound side comes from `TunnelOutbound.factory(sink)`, which hands each frame back towards the client. Your codec writes into it like it writes to a socket, `DirectWriter` included. `adopt` runs straight after `setup`, then the channel reads the bytes you gave `move`.

`session.moved` is true on that channel. The dispatcher doesn't fire `Opened` for it, since it already fired where the client connected. `Closed` fires once the client hangs up or the session ends. Frames for clients on another worker are batched per worker and cross the link at the end of the turn.

### Broadcasting

`mesh.fanout.spread(channels, packet)` sends a packet to a list of sessions wherever their sockets are, encoded once where `reach` allows. `fanout.join(channel, topic)` and `fanout.leave` put a session on a named topic, which is what a gateway publishes to when the mesh has one.

### Asking other workers

`mesh.courier.answer(name, responder)` answers a question. `courier.ask(shard, name, data)` asks one worker, and `courier.seek(name, data)` asks them all and gives the first real answer with the shard it came from. Use it to find a user who could be on any worker.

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

With ports per worker, you can send a client to the owner's port instead of moving its session. `Handoff.of<S>(Courier.of(link, 'chat:handoff'))` keeps a player's state on the link while they reconnect. Give it a courier of its own, with a topic no other part uses.

- `await handoff.depart(shard, key, state)` stores the state for `shard` and gives the token to hand the client, or null if that worker is down.
- `await handoff.arrive(key)` on the new worker takes the state back, or null.
- `handoff.tokenOf(key)` is the token a player was given.

A player who never arrives is passed to the function you give `Handoff.of` as its second argument, with their key and state.

Call `await mesh.shutdown()` before the link closes.

## Across machines

The link is what crosses machines. Give `ShardLink.open` its [`peers` and a `secret`](/scaling/sharding#across-machines) and the protocol doesn't change.
