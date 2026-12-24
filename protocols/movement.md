---
title: Smooth movement
description: 'Draw entities evenly between server ticks, move your own player with no delay, and let the server check shots against what the shooter saw.'
---

# Movement

A server that ticks 20 times a second sends a new position every 50 ms. Three classes turn that into smooth movement:

| Class             | Runs on | What it does                                     |
| ----------------- | ------- | ------------------------------------------------ |
| `EntitySmoother`  | client  | Draws everyone else evenly between ticks         |
| `EntityPredictor` | client  | Moves your own player before the server answers  |
| `WorldHistory`    | server  | Finds where a target was on the shooter's screen |

They work on [entities](/protocols/entities), and each one works without the others.

## Share the rules

Prediction runs the same code on both ends. Put the entity, the input and what the input does in one file.

```ts twoslash [shared.ts]
import { Entity, Field, Packet } from '@netifyjs/protocol'

/**
 * Someone on the map
 * @class
 */
export class Player extends Entity.of({
  x: Field.float32(),
  y: Field.float32(),
  health: Field.uint8().default(100),
}) {}

/**
 * One step
 * @class
 */
export class Walk extends Packet.of({
  turn: Field.uint32(),
  x: Field.int8({ min: -1, max: 1 }),
  y: Field.int8({ min: -1, max: 1 }),
}) {}

/**
 * A shot at someone
 * @class
 */
export class Shoot extends Packet.of({
  target: Field.uint32(),
  time: Field.uint32(),
  x: Field.float32(),
  y: Field.float32(),
}) {}

export const walk = (player: Player, input: Walk): void => {
  player.x += input.x * 4
  player.y += input.y * 4
}
```

`turn` numbers the inputs. The client counts up, and the server says how far it got.

## On the server

Pass the player's entity as `own`, and call `confirm` after each input.

```ts twoslash
import { Entity, Field, Packet } from '@netifyjs/protocol'
class Player extends Entity.of({
  x: Field.float32(),
  y: Field.float32(),
  health: Field.uint8().default(100),
}) {}
class Walk extends Packet.of({
  turn: Field.uint32(),
  x: Field.int8({ min: -1, max: 1 }),
  y: Field.int8({ min: -1, max: 1 }),
}) {}
const walk = (player: Player, input: Walk): void => {
  player.x += input.x * 4
  player.y += input.y * 4
}
// ---cut---
import {
  Opened,
  on,
  when,
  type Session,
  type SyncWorld,
} from '@netifyjs/protocol'

/**
 * Moves players
 * @class
 */
class Game {
  /**
   * World they walk in
   */
  private readonly world: SyncWorld

  /**
   * @param world world they walk in
   */
  public constructor(world: SyncWorld) {
    this.world = world
  }

  /**
   * @param session who joined
   */
  @when<Opened>(Opened)
  public opened(session: Session<Player>): void {
    const player = this.world.add<Player>(new Player({ x: 0, y: 0 }))
    session.user = player
    this.world.watch(session, { own: player, near: player, range: 200 })
  }

  /**
   * @param session who walks
   * @param input the step
   */
  @on<Walk>(Walk)
  public walk(session: Session<Player>, input: Walk): void {
    if (session.user === null) return

    walk(session.user, input)
    this.world.confirm(session, input.turn)
  }
}
```

## On the client

```ts twoslash
import { Entity, Field, Packet, ProtocolClient } from '@netifyjs/protocol'
class Player extends Entity.of({
  x: Field.float32(),
  y: Field.float32(),
  health: Field.uint8().default(100),
}) {}
class Walk extends Packet.of({
  turn: Field.uint32(),
  x: Field.int8({ min: -1, max: 1 }),
  y: Field.int8({ min: -1, max: 1 }),
}) {}
const walk = (player: Player, input: Walk): void => {
  player.x += input.x * 4
  player.y += input.y * 4
}
declare const client: ProtocolClient
declare const me: Player
declare const sprite: (id: number, x: number, y: number) => void
// ---cut---
import { EntityPredictor, EntitySmoother } from '@netifyjs/protocol'

const others = EntitySmoother.of<Player, 'x' | 'y'>(client.entities, Player, {
  fields: ['x', 'y'],
})

const own = EntityPredictor.of<Player, Walk, 'x' | 'y'>(client, {
  entity: me,
  step: walk,
  fields: ['x', 'y'],
})

const press = (x: number, y: number): void => {
  own.send(Walk.of({ turn: own.next, x, y }))
}

const draw = (): void => {
  others.update()
  for (const player of client.entities.all<Player>(Player)) {
    const { x, y } = player === me ? own.draw() : others.of(player)
    sprite(player.id, x, y)
  }

  requestAnimationFrame(draw)
}
```

`own.send` sends the input and applies it to `own.entity` straight away. Each update from the server replaces the guess, and inputs the server hasn't got to are applied again on top.

If the guess was wrong, like when another player blocked the way, `own.draw()` eases over to the right spot.

::: tip
Everything `step` reads has to be on the entity or the input. If players can jump, make their speed a field too.
:::

After a respawn or a server restart, call `own.follow(player)` with the new entity.

## Check shots

What a player sees is a little behind the server. Send the time that was on screen, and `WorldHistory` finds where the target was at that moment.

```ts twoslash
import { Entity, Field, Packet } from '@netifyjs/protocol'
class Player extends Entity.of({
  x: Field.float32(),
  y: Field.float32(),
  health: Field.uint8().default(100),
}) {}
class Shoot extends Packet.of({
  target: Field.uint32(),
  time: Field.uint32(),
  x: Field.float32(),
  y: Field.float32(),
}) {}
declare const world: SyncWorld
// ---cut---
import { WorldHistory, type Session, type SyncWorld } from '@netifyjs/protocol'

const history = WorldHistory.of<Player, 'x' | 'y'>(world, Player, {
  fields: ['x', 'y'],
  keep: 500,
})

const shoot = (session: Session<Player>, shot: Shoot): void => {
  const target = world.get(shot.target)
  if (!(target instanceof Player)) return

  const seen = history.at(target, shot.time)
  if (Math.hypot(seen.x - shot.x, seen.y - shot.y) < 1) target.health -= 10
}
```

The client fills in `time` with `others.time`. The server never goes back further than `keep`, whatever a client asks for.

## Options

| Option    | On                | Default              | What it sets                                |
| --------- | ----------------- | -------------------- | ------------------------------------------- |
| `fields`  | all three         |                      | Number fields to work on                    |
| `jump`    | all three         | none                 | Distance that counts as a teleport          |
| `circles` | smoother, history | none                 | Size of a full turn, like `{ facing: 360 }` |
| `delay`   | smoother          | two ticks and jitter | How far behind the server it draws, in ms   |
| `ease`    | predictor         | 100 ms               | How long a wrong guess takes to put right   |
| `keep`    | history           | 500 ms               | How far back it goes                        |

With `circles`, a turn from 350 to 10 degrees goes the short way round.

## Next

- [Entities](/protocols/entities) for who sees what
- [Reliable UDP](/protocols/udp) for games that move a lot
- [Game servers](/scaling/games) for zones and shards
