---
title: Entities and state sync
description: 'Share players, monsters and items with every client. Change a property on the server and each player gets only what changed near them, in the browser and over UDP.'
---

# Entities

Entities are the things in your world, like players, monsters and chests. You change them on the server with plain property sets. On each tick, every player is sent what changed near them.

## Describe them

```ts twoslash
import { Entity, Field } from '@netifyjs/protocol'

/**
 * Someone on the map
 * @class
 */
export class Player extends Entity.of({
  name: Field.string({ max: 16 }),
  x: Field.quantized({ min: -2048, max: 2048, bits: 16 }),
  y: Field.quantized({ min: -2048, max: 2048, bits: 16 }),
  health: Field.uint8().default(100),
}) {}
```

They use the same [fields](/protocols/packets) as packets, 32 at most. Put the class in a file both ends import.

## Share a world

::: code-group

```ts twoslash [server.ts]
import { Entity, Field } from '@netifyjs/protocol'
class Player extends Entity.of({
  name: Field.string({ max: 16 }),
  x: Field.quantized({ min: -2048, max: 2048, bits: 16 }),
  y: Field.quantized({ min: -2048, max: 2048, bits: 16 }),
  health: Field.uint8().default(100),
}) {}
// ---cut---
import {
  BinaryProtocol,
  Closed,
  Opened,
  Packet,
  PacketDispatcher,
  ProtocolServer,
  SyncWorld,
  on,
  when,
  type AnyEntity,
  type Session,
} from '@netifyjs/protocol'

/**
 * A step in some direction
 * @class
 */
class Walk extends Packet.of({
  x: Field.int8({ min: -1, max: 1 }),
  y: Field.int8({ min: -1, max: 1 }),
}) {}

const protocol = BinaryProtocol.of({ length: 2, opcode: 1 })
  .add<Walk>(1, Walk, 'client')
  .entity<Player>(1, Player)

const world = SyncWorld.of(protocol, {
  at: (entity: AnyEntity): Player | null =>
    entity instanceof Player ? entity : null,
})

/**
 * Puts players on the map
 * @class
 */
class Game {
  /**
   * Adds a player and shows them what's nearby
   * @param session who joined
   */
  @when<Opened>(Opened)
  public opened(session: Session<Player>): void {
    const player = world.add<Player>(new Player({ name: 'ada', x: 0, y: 0 }))
    session.user = player
    world.watch(session, { near: player, range: 200 })
  }

  /**
   * Moves a player
   * @param session who's walking
   * @param packet which way
   */
  @on<Walk>(Walk)
  public walk(session: Session<Player>, packet: Walk): void {
    if (session.user === null) return

    session.user.x += packet.x * 5
    session.user.y += packet.y * 5
  }

  /**
   * Takes a player off the map
   * @param session who left
   */
  @when<Closed>(Closed)
  public closed(session: Session<Player>): void {
    if (session.user !== null) world.delete(session.user)
  }
}

await ProtocolServer.listen({
  protocol,
  dispatcher: PacketDispatcher.of<Player>().add<Game>(new Game()),
  websocket: { port: 7001 },
  udp: { port: 7000 },
})

world.start(50)
```

```ts twoslash [client.ts]
import { Entity, Field, Packet } from '@netifyjs/protocol'
class Player extends Entity.of({
  name: Field.string({ max: 16 }),
  x: Field.quantized({ min: -2048, max: 2048, bits: 16 }),
  y: Field.quantized({ min: -2048, max: 2048, bits: 16 }),
  health: Field.uint8().default(100),
}) {}
class Walk extends Packet.of({
  x: Field.int8({ min: -1, max: 1 }),
  y: Field.int8({ min: -1, max: 1 }),
}) {}
// ---cut---
import {
  BrowserBinaryProtocol,
  ProtocolClient,
  type LeaveReason,
} from '@netifyjs/protocol'

const client = ProtocolClient.connect('ws://127.0.0.1:7001', {
  protocol: BrowserBinaryProtocol.of({ length: 2, opcode: 1 })
    .add<Walk>(1, Walk, 'client')
    .entity<Player>(1, Player),
})

client.entities.onEnter<Player>(Player, (player: Player): void => {
  console.log(`${player.name} is at ${String(player.x)}`)
})

client.entities.onChange<Player>(
  Player,
  (player: Player, fields: ReadonlySet<string>): void => {
    if (fields.has('health')) console.log(player.name, player.health)
  },
)

client.entities.onLeave<Player>(
  Player,
  (player: Player, reason: LeaveReason): void => {
    console.log(player.name, reason)
  },
)

await client.ready
client.send(Walk.of({ x: 1, y: 0 }))
```

:::

`world.start(50)` ticks 20 times a second. Call `world.tick()` yourself if you already have a game loop.

A value that doesn't fit its field throws where you set it. Setting the same value again sends nothing, and neither does a move too small for a quantized field to show.

::: warning
Lists, sets and nested values are compared when you set the property. Assign a new one, like `player.items = [...player.items, 'sword']`. `push` isn't noticed.
:::

## Who sees what

| `watch` option | Default            | What it sets                                                 |
| -------------- | ------------------ | ------------------------------------------------------------ |
| `near`         | none               | What they stay close to, an entity or a fixed `{ x, y }`     |
| `range`        | everything         | How far they see                                             |
| `own`          | none               | The entity they steer, for [prediction](/protocols/movement) |
| `margin`       | a tenth of `range` | Extra distance before something disappears                   |
| `sees`         | everything         | Whether they may see an entity at all                        |
| `maxBytes`     | 32 KiB             | Most bytes a tick                                            |

`range` needs `at` on the world, which says where an entity stands. Return null for things everybody sees, like a scoreboard.

Use `sees` for fog of war, stealth or private items. Entities it turns down never reach that player's machine.

```ts twoslash
import { Entity, Field, type Session, type SyncWorld } from '@netifyjs/protocol'
class Player extends Entity.of({
  team: Field.uint8(),
  hidden: Field.boolean(),
}) {}
declare const world: SyncWorld
declare const session: Session
declare const me: Player
// ---cut---
import type { AnyEntity } from '@netifyjs/protocol'

world.watch(session, {
  near: me,
  range: 200,
  sees: (entity: AnyEntity): boolean =>
    !(entity instanceof Player) || !entity.hidden || entity.team === me.team,
})
```

Call `watch` again to change what someone sees, and `unwatch` to clear their view. `cell` on the world is the width of its grid squares, 100 by default. Somewhere near your usual `range` works well.

## On the client

| `client.entities`          | What it does                                   |
| -------------------------- | ---------------------------------------------- |
| `get(id)`                  | One entity by its id, or null                  |
| `all(Player)`              | Every entity of a class                        |
| `size`, `tick`             | How many there are, and the newest server tick |
| `time`                     | World time of that tick, in ms                 |
| `onEnter(type, listener)`  | Something came into view                       |
| `onChange(type, listener)` | Fields changed, with their names               |
| `onLeave(type, listener)`  | Something went, with the reason                |
| `onTick(listener)`         | A tick's changes are all in                    |

The reason is `hidden` for out of view, `removed` for deleted from the world, and `closed` for a session that ended. An entity keeps the same object and `id` for as long as it's in view.

A server's `entity.id` is the same number, handy for packets like `Attack.of({ target: monster.id })`.

## Bad connections

- On UDP, positions go over an unreliable lane. A lost packet isn't resent. The next tick carries the newest values of whatever it held.
- Players who can't keep up skip ticks, then get the newest values.
- A player over `maxBytes` gets the rest over the next few ticks.
- With [`resumable()`](/protocols/resume), a player who drops comes back to the same entities and gets what changed.

## How much it costs

One core ticking 2000 players on TCP, each with 51 others in view:

| What moves each tick | Median tick |
| -------------------- | ----------- |
| Everyone             | 7 ms        |
| One in ten           | 5 ms        |

Use `Field.quantized` for positions. Two of them at 16 bits take 4 bytes, against 8 for two `float32`s.

## Next

- [Movement](/protocols/movement) between ticks, and with no delay for your own player
- [Inspector](/production/inspector) to see what each field costs
- [Resume](/protocols/resume) for players who drop
- [Game servers](/scaling/games) for transports, zones and shards
- [Testing](/production/testing#protocoltest) entities without sockets
