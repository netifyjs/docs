---
title: Sharding game worlds
description: 'Split a game world over processes with ShardMap and ShardLink. Each shard gets its own port, and players move between shards with a token.'
---

# Sharding

[Clustering](/scaling/clustering) lets the kernel pick a process for each player. Sharding gives each process (a shard) its own part of the world and its own port, so players in one zone share a process and a `ChannelGroup`.

- `ShardMap` decides which shard owns each zone.
- `ShardLink` carries messages, requests and players between shards.

## Starting the shards

The parent is an ordinary `Cluster`. Each shard reads its index, looks up its port in a `ShardMap` and opens a `ShardLink`.

::: code-group

```ts twoslash [cluster.ts]
import { Cluster } from '@netifyjs/netify'

new Cluster({
  script: `${import.meta.dir}/shard.ts`,
  workers: 4,
}).start()
```

```ts twoslash [shard.ts]
import {
  Cluster,
  ServerBootstrap,
  ShardLink,
  ShardMap,
  type Channel,
} from '@netifyjs/netify'

export const shards = new ShardMap({ count: 4, port: 7000 })
export const link = await ShardLink.open()

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {})
  .bind({ port: shards.portOf(link.id) })

Cluster.ready()
```

:::

Shard 0 listens on 7000, shard 1 on 7001 and so on. Leave `reusePort` off.

Pick ports below 32768. Linux uses 32768 and up for outgoing connections, and one can take a shard's port while it's down. Deploy with `cluster.reload('stop-first')` so each shard frees its port before its replacement binds.

## Finding a zone's shard

`shardOf` returns the shard that owns a zone id or name. Every process with the same settings gets the same answer, so a login server can send players to the right port.

```ts twoslash
import { ShardMap } from '@netifyjs/netify'

const shards = new ShardMap({ count: 4, port: 7000 })

shards.shardOf('forest')
shards.portFor('forest')
shards.shardOf(12)
```

Numeric ids go round the shards in turn, so zone 12 lands on shard 0 and zone 13 on shard 1. Names are hashed.

## Messages

`send` goes to one shard and `broadcast` to all the others. Each listener gets the data and the sender's shard id.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()

link.on('chat', (data: unknown, from: number): void => {
  console.log(`shard ${String(from)} says`, data)
})

link.send(2, 'chat', { text: 'hello' })
link.broadcast('chat', { text: 'server restarting soon' })
```

Data is copied with structured clone, like `postMessage`. Class instances arrive as plain objects.

If a listener throws, the rest still run and the link logs `Shard listener failed`. Pass a `logger` to `ShardLink.open` to send those reports elsewhere.

A message for a shard that's down, or one with more than `maxBacklog` bytes waiting, is dropped. `send` returns false then, and `broadcast` returns how many shards it reached.

## Raw bytes

`link.bytes.send` sends an already encoded payload without the structured clone step.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()

link.bytes.on('frames', (bytes: Uint8Array, from: number): void => {
  console.log(`shard ${String(from)} sent ${String(bytes.length)} bytes`)
})

const queued = link.bytes.send(2, 'frames', Uint8Array.of(1, 2, 3))
```

Bytes keep their order, including against anything you `send` to the same shard. `link.bytes.send` returns false when the shard is down or backed up. Each topic has one listener, which `link.bytes.off` removes.

## Requests

`request` asks a shard and waits, and `handle` sets up the answer. A responder can return a value or a promise. If it throws, the request rejects with the same message.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()

const online = new Set<string>(['ana'])

link.handle('online', (name: unknown): boolean => online.has(String(name)))

const found = await link.request<boolean>(3, 'online', 'ana')
```

After 5 seconds a request fails with `Request timed out`. If the target isn't running, it fails with `Shard is down` straight away. Change the wait with `timeout` on the link, or pass one in milliseconds as the last argument of `request`.

The errors are `ShardDownError` and `NoHandlerError`, so you can check them with `instanceof`. `NoHandlerError` means the other shard has no `handle` for that topic.

## Routing requests by key

`ShardRouter` routes requests and messages by key over a `ShardLink`, paired with either dynamic [`ShardSlots`](/scaling/membership) or a static `ShardMap`. Callers pass a string or numeric key instead of resolving shard ids by hand.

```ts twoslash
import {
  ShardLink,
  ShardMap,
  ShardRouter,
  type ScatterResult,
} from '@netifyjs/netify'

const link = await ShardLink.open()
const shards = new ShardMap({ count: 4, port: 7000 })
const router = ShardRouter.of({ link, shards, timeout: 3000 })

const scores = new Map<string, number>([['guild-7', 120]])

router
  .handle<{ readonly delta: number }, number>(
    'score:add',
    (data: { readonly delta: number }, from: number, key: string): number => {
      const next = (scores.get(key) ?? 0) + data.delta
      scores.set(key, next)
      return next
    },
  )
  .on<{ readonly text: string }>(
    'guild:notice',
    (data: { readonly text: string }, from: number, key: string): void => {
      console.log(`${key} from shard ${String(from)}: ${data.text}`)
    },
  )
  .handleScatter<null, number>('guilds:count', (): number => scores.size)

const total = await router.ask<number>('guild-7', 'score:add', { delta: 10 })
router.send('guild-7', 'guild:notice', { text: `score is ${String(total)}` })

const counts: readonly ScatterResult<number>[] = await router.scatter<number>(
  'guilds:count',
  null,
  { timeout: 2000 },
)
for (const entry of counts) {
  if (entry.ok) {
    console.log(`shard ${String(entry.shard)} holds ${String(entry.value)}`)
  } else {
    console.warn(`shard ${String(entry.shard)} failed: ${entry.error.message}`)
  }
}

router.close()
```

| Option        | Default           | What it sets                                                   |
| ------------- | ----------------- | -------------------------------------------------------------- |
| `link`        | Required          | Inter-shard `ShardLink`                                        |
| `slots`       | None              | Dynamic `ShardSlots` table, mutually exclusive with `shards`   |
| `shards`      | None              | Static `ShardMap`, mutually exclusive with `slots`             |
| `topicPrefix` | `'netify:route:'` | Prefix prepended to internal link topics                       |
| `retries`     | `1`               | Retry attempts after a slot migration redirect                 |
| `retryDelay`  | `25`              | Milliseconds waited before retrying without a replacement hint |
| `timeout`     | Link default      | Default timeout in ms for `ask` and `scatter`                  |

- `handle` and `ask`: if this shard owns `key`, `ask` invokes the local handler directly without touching the link. For a remote key, it sends the request to the owning shard. With `ShardSlots`, if the slot moved while the call was in flight, the contacted shard returns a redirect and `ask` retries automatically up to `retries` times. An `ask` for a slot that's moving waits up to a second for the move to finish.
- `on` and `send`: fire-and-forget delivery to the shard owning `key`, invoking locally when owned here. A message for a slot that's moving waits up to a second, then goes to whichever shard has it.
- `handleScatter` and `scatter`: fans out a request in parallel across every shard in `link.members.ids` (`includeSelf: true` by default). Each item in the returned array is `{ shard, ok: true, value }` or `{ shard, ok: false, error }`, so one failed shard never rejects the rest.
- `close()`: detaches every handler and listener from `link`.

## Moving a player

A player walking into another shard's zone moves in four steps:

1. The old shard calls `link.handoffs.start`, which keeps a copy of the player's state and returns a token.
2. The old shard sends the client that token and the new shard's port.
3. The client connects to the new shard and sends the token.
4. The new shard calls `claim`, which fetches the state from the old shard.

```ts twoslash
import { ShardLink, ShardMap } from '@netifyjs/netify'

const shards = new ShardMap({ count: 4, port: 7000 })
const link = await ShardLink.open()

type Player = { name: string; x: number; y: number }

const player: Player = { name: 'ana', x: 10, y: 4 }
const target = shards.shardOf('desert')
const token = link.handoffs.start(target, player)

const arrived = await link.handoffs.claim<Player>(token)
```

`claim` works once per token, and only on the shard the player was sent to. After that, or after 30 seconds, it returns null. `handoffTimeout` on the link changes the limit.

`start` copies the state when you call it. Later changes to the object don't travel.

The old shard owns the player and keeps their state until the new shard confirms the arrival. If `claim` returns null or rejects, send the player back to the old shard with the same token and call `recall` there.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()

type Player = { name: string; x: number; y: number }

declare const token: string
// ---cut---
const player = await link.handoffs.recall<Player>(token)
```

Whichever of `claim` and `recall` reaches the old shard first gets the player, and the other gets null. A player can't end up on two shards, even if the network drops.

If the new shard claimed the player and then crashed, `recall` waits for the restart and gives the player back. If it stays unreachable for the whole request `timeout`, `recall` rejects with `Shard is down`.

## Stopping a shard

A shard holds the state of every player it handed off until they're claimed. Wait for `drain` before you close the link.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()
// ---cut---
import { Cluster } from '@netifyjs/netify'

Cluster.onStop(async (): Promise<void> => {
  await link.handoffs.drain()
  await link.close()
})
```

`drain` resolves once every handed off player has arrived, been recalled or timed out.

## When a shard crashes

`Cluster` restarts a crashed shard straight away, but empty. Its players are disconnected and it doesn't know them when they come back. Keep things like inventory in a database and load them on rejoin.

Once the connection to a dead shard drops, requests to it fail with `Shard is down` and anything queued for it is thrown away.

The `lost` event gives you a shard's id each time its connection drops. Clear out what you were holding for it there, like players waiting on a reply. `link.events.off` removes the callback.

```ts
link.events.on('lost', (shard: number): void => {
  console.log(`lost shard ${String(shard)}`)
})
```

A player in the middle of a move when a shard crashes:

| What crashed                                  | What happens to the player                                                                          |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The new shard, before it was reached          | `start` still works. The player can't connect or `claim` returns null, and `recall` puts them back. |
| The old shard, before the claim               | The player goes down with it, and `claim` rejects with `Shard is down`.                             |
| The new shard, partway through a claim        | `recall` brings the player back to the old shard.                                                   |
| The new shard, after the player fully arrived | The player lives there now and goes down with it.                                                   |

`Cluster` only restarts a shard once the old process has gone. If you run shards yourself, don't start a replacement on an address while the old one might still be running.

The `chaos` benchmark has bots walk between zones and check their state after every handoff, while random shards get a `SIGKILL`. One run had 2000 players on 4 shards for 30 seconds, a kill every second and almost every step crossing shards. That came to about 440,000 handoffs at a 7 ms median:

- a few thousand were caught by a kill on the new shard and recalled by the old one
- a few hundred were waiting on an old shard that got killed, and went down with it
- under 100 had finished arriving when their new shard was killed

Disconnected players were back in about 250 ms. No state came back wrong and nobody turned up on two shards.

## Gateways

To keep the whole world in one process, a [`Gateway`](/scaling/games#gateways) spreads only the socket writes over the other shards.

## Across machines

By default shards talk over Unix sockets named after their cluster. To spread over machines, give every shard the same address list and its own `id`. Each listens on its own entry.

```ts twoslash
import { ShardLink, type ShardPeer } from '@netifyjs/netify'

const peers: ShardPeer[] = [
  { hostname: '10.0.0.1', port: 7400 },
  { hostname: '10.0.0.1', port: 7401 },
  { hostname: '10.0.0.2', port: 7400 },
  { hostname: '10.0.0.2', port: 7401 },
]

const link = await ShardLink.open({
  id: Number(Bun.env.SHARD),
  peers,
  secret: Bun.env.SHARD_SECRET ?? '',
})
```

`send`, `request` and `handoffs` work as on one machine. Requests to a shard that can't be reached fail with `Shard is down`, and the next message tries to connect again. If nothing listens at its address, the error is a `ShardStoppedError`.

### Securing the links

Give every shard the same `secret`. A link has to prove it before any messages get through, and frames between machines use AES-256-GCM. A wrong or missing secret gets `Secret does not match`, and a tampered frame closes the connection.

If another machine can reach a shard's address, `open` throws `Secret is missing` until you set one. `insecure: true` runs plain links anyway, so keep those on a private network. Loopback addresses don't need a secret.

Inside one `Cluster` the cluster makes a secret at start and its workers pick it up. Those links run over Unix sockets and aren't encrypted.

### Versions

Connecting shards agree on the newest link protocol version they both speak, so you can upgrade them one at a time. See [Rolling upgrades](/scaling/membership#rolling-upgrades).

### Shards that come and go

A fixed `peers` list suits a cluster you size once. To add and remove shards while it runs, and move zones with their players still connected, see [Adding and removing shards](/scaling/membership).

## Watching it

`link.stats` keeps running counts of:

- messages sent and received
- requests, and how many failed
- connections made, dropped and refused
- handoffs made, claimed, recalled and expired
- `departing`, the handed-off players still waiting to arrive
- `shed`, messages dropped for a shard that was down or over its `maxBacklog`

`link.members.connections` tells you how this shard is doing with each of the others:

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()
// ---cut---
for (const other of link.members.connections) {
  if (other.isConnected) continue
  console.warn(`shard ${String(other.shard)} at ${other.address} is down`)
}
```

| Field         | What it is                            |
| ------------- | ------------------------------------- |
| `shard`       | The other shard's id                  |
| `address`     | Where it listens                      |
| `isConnected` | Whether messages can go out right now |
| `failures`    | Dials that failed in a row            |
| `bytes`       | Bytes sent since it connected         |
| `pending`     | Bytes still waiting to go out         |

`router.stats` counts requests asked and answered, retries, failures, scattered calls, and messages sent, received, dropped and held for a moving slot.

To export them, see [Metrics](/scaling/metrics). To see every shard, link and slot on one page, run the [inspector](/production/inspector).

## Cost

Messages sent in the same tick go out as one frame per shard. Two shards on one host pass about 3.3 million messages a second one way, and a single request takes about 15 µs (see [Performance](/scaling/performance#between-shards)). Keep game state that changes every tick inside the shard that owns it.

Outside a cluster and without `peers`, `ShardLink` runs as a lone shard 0 and delivers to itself.

## Next

- [Game servers](/scaling/games) for the tick loop each shard runs
- [Deploying](/production/deploying)
