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

A room's sessions only see each other in one process, so each room lives on one shard. `ShardMap` picks the shard, and a player heading for a room on another shard gets a token and that shard's port. The client reconnects there and hands the token in.

```ts twoslash
import { PacketCodec, Protocol } from '@netifyjs/protocol'

declare class Travel {
  public readonly room: string
  private constructor()
}
declare class Moved {
  public readonly port: number
  public readonly token: string
  private constructor()
  public static of(port: number, token: string): Moved
}
declare class Arrive {
  public readonly token: string
  private constructor()
}
declare class ChatCodec extends PacketCodec<object> {
  public constructor(protocol: ChatProtocol)
  protected decode(): void
}
declare class ChatProtocol extends Protocol {
  public constructor(role: 'server' | 'client')
  public codec(): ChatCodec
  public encode(packet: unknown): Uint8Array | null
}
// ---cut---
import {
  Cluster,
  ServerBootstrap,
  ShardLink,
  ShardMap,
  type Channel,
} from '@netifyjs/netify'
import { PacketDispatcher, type Session, on } from '@netifyjs/protocol'

/**
 * Someone who's logged in
 */
type Player = {
  /**
   * Name they play under
   */
  readonly name: string
  /**
   * Room they're in
   */
  readonly room: string
}

const shards = new ShardMap({ count: 4, port: 7000 })
const link = await ShardLink.open()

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
  public travel(session: Session<Player>, packet: Travel): void {
    if (session.user === null) return

    const player = { ...session.user, room: packet.room }
    const target = shards.shardOf(packet.room)
    if (target === link.id) {
      session.user = player
      return
    }

    const token = link.handoff(target, player)
    session.send(Moved.of(shards.portOf(target), token))
    void session.close()
  }

  /**
   * Takes over a player sent from another shard
   * @param session the new connection
   * @param packet token they were given
   */
  @on<Arrive>(Arrive)
  public async arrive(session: Session<Player>, packet: Arrive): Promise<void> {
    const player = await link.claim<Player>(packet.token)
    if (player === null) {
      await session.close()
      return
    }

    session.user = player
  }
}

const protocol = new ChatProtocol('server')
const dispatcher = PacketDispatcher.of<Player>().add<Doors>(new Doors())

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<ChatCodec>('chat', protocol.codec())
      .addLast<PacketDispatcher<Player>>('game', dispatcher)
  })
  .bind({ port: shards.portOf(link.id) })

Cluster.onStop(async (): Promise<void> => {
  await link.drain()
  await link.close()
})

Cluster.ready()
```

Start it with a `Cluster` of four workers, as in [Starting the shards](/scaling/sharding#starting-the-shards).

- `handoff` copies the state there and then. The old shard keeps it until the claim.
- `claim` works once per token, within 30 seconds.
- If the claim fails, send the player back with the same token and call `recall` on the old shard. See [Moving a player](/scaling/sharding#moving-a-player).
- `arrive` is `async`, so the dispatcher holds that client's later packets until the claim settles.

## Next

- [Sharding](/scaling/sharding): messages, requests and crashes between shards
- [Game servers](/scaling/games): ticks, packed state and gateways
- [Adding and removing shards](/scaling/membership): shards that join and leave while running
