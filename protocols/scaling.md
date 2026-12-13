---
title: Protocols across cores
description: 'Run your own protocol on every core or across machines with Netify clustering, sharding and gateways.'
---

# Across cores

Your protocol is a codec and a dispatcher in a Netify pipeline. It scales like any other Netify server.

| Layout                                          | What your protocol gets                                                   |
| ----------------------------------------------- | ------------------------------------------------------------------------- |
| [`Cluster`](/scaling/clustering)                | The same server on every core, sharing a port. Workers share nothing      |
| [`ShardMap` and `ShardLink`](/scaling/sharding) | Each shard owns its rooms and has its own port. Players move with a token |
| [`Gateway`](/scaling/games#gateways)            | One process runs the game and the others hold the sockets                 |
| [`WorkerPool`](/scaling/workers#workerpool)     | Password hashes and other slow jobs off the event loop                    |

## Rooms on shards

A room's sessions only see each other in one process, so each room lives on one shard. `ShardMap` picks the shard, and `session.move` sends a player there with their state. The client follows on its own.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

class Login extends Packet.of({ name: Field.string({ max: 16 }) }) {}
class Travel extends Packet.of({ room: Field.string({ max: 32 }) }) {}
declare const save: (player: Player) => Promise<void>
type Player = { readonly name: string; readonly room: string }
// ---cut---
import {
  Cluster,
  ServerBootstrap,
  ShardLink,
  ShardMap,
  type Channel,
} from '@netifyjs/netify'
import {
  Closed,
  JsonProtocol,
  Moved,
  PacketDispatcher,
  on,
  when,
  type TextCodec,
  type Session,
} from '@netifyjs/protocol'

const shards = new ShardMap({ count: 4, port: 7000 })
const link = await ShardLink.open()
const protocol = JsonProtocol.of()
  .add<Login>('login', Login)
  .add<Travel>('travel', Travel)
  .sharded({ link, shards })

/**
 * Sends players to the shard that owns their room
 * @class
 */
class Doors {
  /**
   * Moves a player into a room, on this shard or another
   * @param session who's travelling
   * @param packet where to
   */
  @on<Travel>(Travel)
  public async travel(session: Session<Player>, packet: Travel): Promise<void> {
    if (session.user === null) return

    session.user = { ...session.user, room: packet.room }
    const target = shards.shardOf(packet.room)
    if (target !== link.id) await session.move(target)
  }

  /**
   * Welcomes a player from another shard
   * @param session who arrived, with their state
   */
  @when<Moved>(Moved)
  public moved(session: Session<Player>): void {
    console.log(`${session.user?.name ?? ''} is in ${session.user?.room ?? ''}`)
  }

  /**
   * Saves a player who logged off
   * @param session who left
   */
  @when<Closed>(Closed)
  public async closed(session: Session<Player>): Promise<void> {
    if (session.user !== null && !session.moving) await save(session.user)
  }
}

const dispatcher = PacketDispatcher.of<Player>().add<Doors>(new Doors())

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<TextCodec>('game', protocol.codec())
      .addLast<PacketDispatcher<Player>>('doors', dispatcher)
  })
  .bind({ port: shards.portOf(link.id) })

Cluster.onStop(async (): Promise<void> => {
  await link.drain()
  await link.close()
})

Cluster.ready()
```

Start it with a `Cluster` of four workers, as in [Starting the shards](/scaling/sharding#starting-the-shards).

1. `session.move` hands `session.user` to the new shard, sends the client its port and a token, and hangs up.
2. The client connects there and hands in the token before anything else.
3. The new shard claims the player, sets `session.user` and fires `Moved`. That client's later packets wait for the claim.

`session.moving` tells a `Closed` listener the player is moving, not logging off.

| Option   | Default            | What it is                                                           |
| -------- | ------------------ | -------------------------------------------------------------------- |
| `link`   | Required           | This shard's `ShardLink`, on servers                                 |
| `shards` | Required           | The `ShardMap` with every shard's port, on servers                   |
| `host`   | `''`               | Host clients reach the other shards on, empty for the same one       |
| `store`  | `MemoryLimitStore` | Rate limit store for arrival claims, pass `RedisLimitStore` to share |

Pass a [`RedisLimitStore`](/protocols/guards#stores) as `store` so unauthenticated arrival claim attempts are rate limited across the whole cluster.

## The client

The client's protocol calls `sharded()` too, and connects through a [`ReconnectingClient`](/guide/clients#reconnecting).

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

class Login extends Packet.of({ name: Field.string({ max: 16 }) }) {}
class Travel extends Packet.of({ room: Field.string({ max: 32 }) }) {}
// ---cut---
import { Bootstrap, ReconnectingClient, type Channel } from '@netifyjs/netify'
import {
  JsonProtocol,
  Moved,
  Opened,
  PacketDispatcher,
  when,
  type TextCodec,
  type Session,
} from '@netifyjs/protocol'

const protocol = JsonProtocol.of({ role: 'client' })
  .add<Login>('login', Login)
  .add<Travel>('travel', Travel)
  .sharded()

/**
 * The player's side
 * @class
 */
class Player {
  /**
   * Logs in on the first shard
   * @param session the connection
   */
  @when<Opened>(Opened)
  public opened(session: Session): void {
    session.send(Login.of({ name: 'ada' }))
    session.send(Travel.of({ room: 'desert' }))
  }

  /**
   * Carries on after a move
   */
  @when<Moved>(Moved)
  public moved(): void {
    console.log('in the desert')
  }
}

const dispatcher = PacketDispatcher.of().add<Player>(new Player())
const client = new ReconnectingClient(
  new Bootstrap().handler((channel: Channel): void => {
    channel.pipeline
      .addLast<TextCodec>('game', protocol.codec())
      .addLast<PacketDispatcher>('player', dispatcher)
  }),
  { hostname: '127.0.0.1', port: 7000 },
)

await client.start()
```

A connection made for a move fires `Moved` instead of `Opened`, so the login doesn't run twice.

Without a `ReconnectingClient`, listen for `Move` with `@when`. It has the `host`, `port` and `token`. Connect there yourself and send `Arrive.of({ token })` first.

## When a move fails

| What happens                           | What the player gets                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| The claim fails or the shard is down   | Sent back to the old shard with the same token, which [recalls](/scaling/sharding#moving-a-player) them |
| Nobody holds the player any more       | A hang up with `Player is lost`, then a fresh connection to log in again                                |
| The client has no `ReconnectingClient` | `Move needs a reconnecting client`, unless something listens for `Move`                                 |

## On the wire

| Format            | Move and Arrive                                                               |
| ----------------- | ----------------------------------------------------------------------------- |
| Binary            | The two opcodes below the handshake's, like 251 and 252 for a one byte opcode |
| JSON, MessagePack | `_move` and `_arrive` as the `type`                                           |
| XML               | `<_move>` and `<_arrive>`                                                     |

A [protocol of your own](/protocols/custom) overrides `reserveMoves()` to add `Move` and `Arrive` under keys it picks. Otherwise `sharded` throws `Protocol has no moves`.

## Session registry

`SessionRegistry` tracks online users by string id across a single process or across shards over a `ShardLink`. Sessions unregister automatically when they close.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'
import {
  Field,
  JsonProtocol,
  Packet,
  SessionRegistry,
  type Session,
} from '@netifyjs/protocol'

type Player = { readonly name: string }

/**
 * A direct whisper to one player
 * @class
 */
class Whisper extends Packet.of({
  from: Field.string({ max: 16 }),
  text: Field.string({ max: 200 }),
}) {}

/**
 * Tells a displaced client why it was disconnected
 * @class
 */
class Kicked extends Packet.of({
  reason: Field.string({ max: 64 }),
}) {}

const link = await ShardLink.open()
const protocol = JsonProtocol.of()
  .add<Whisper>('whisper', Whisper)
  .add<Kicked>('kicked', Kicked)

const registry = SessionRegistry.of<Player>({
  protocol,
  link,
  evictDuplicates: true,
  onEvict: (session: Session<Player>, id: string, reason?: string): void => {
    session.send(Kicked.of({ reason: reason ?? 'Signed in elsewhere' }))
    console.log(`evicted ${id}`)
  },
})

declare const session: Session<Player>
registry.register('player-42', session)

if (registry.isOnline('player-42')) {
  const shard = registry.ownerOf('player-42')
  console.log(`shard ${String(shard)}, ${String(registry.totalOnline)} online`)
  registry.sendTo(
    'player-42',
    Whisper.of({ from: 'ada', text: 'ready for raid?' }),
  )
}

registry.kick('player-42', 'Maintenance')
await registry.close()
```

| Option            | Default              | What it sets                                                         |
| ----------------- | -------------------- | -------------------------------------------------------------------- |
| `protocol`        | None                 | Protocol encoding cross-shard `sendTo` packets, required with `link` |
| `link`            | None                 | `ShardLink` syncing presence, evictions, kicks and direct sends      |
| `topicPrefix`     | `'netify:registry:'` | Link topic prefix isolating multiple registries                      |
| `evictDuplicates` | `true`               | Evicts an existing session with the same id on a new login           |
| `onEvict`         | None                 | Runs right before closing an evicted or kicked session               |
| `maxSessions`     | `0` (unlimited)      | Most local sessions tracked at once                                  |
| `maxIdLength`     | `256`                | Maximum user id length in UTF-16 code units, `0` for unlimited       |

- Presence: `register` and `unregister` manage local sessions. `get` returns a local session and `idOf` looks up its user id. `isOnline`, `ownerOf` and `totalOnline` cover the whole cluster.
- Cross-shard sends: `sendTo` sends straight to a local session. For a user on another shard, it encodes the packet once and forwards the raw wire bytes over `ShardLink`, so the receiving shard writes them without re-encoding.
- Kicks and duplicate logins: `kick(id, reason)` disconnects a user locally or relays the kick to their owning shard. When `evictDuplicates` is `true`, concurrent logins for the same id resolve deterministically via a logical clock and shard id tie-breaker. `onEvict` runs right before the displaced session closes, so you can send a final notice first.

Call `await registry.close()` on shutdown, or pass `registry` to `Shutdown.watch`.

## Next

- [Sharding](/scaling/sharding): messages, requests and crashes between shards
- [Game servers](/scaling/games): ticks, packed state and gateways
- [Adding and removing shards](/scaling/membership): shards that join and leave while running
