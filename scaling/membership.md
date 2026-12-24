---
title: Adding and removing shards
description: 'Grow and shrink a sharded cluster while it runs, with discovery through a file, DNS or Redis, slots that move with their players, load balancing and rolling upgrades.'
---

# Adding and removing shards

With a fixed list of [shards](/scaling/sharding), every shard knows the others before it starts and a zone never moves. Discovery and slots let shards join and leave while the cluster runs, and move zones without kicking anyone off.

## Finding shards

Pass a `discovery` in place of `peers`, and the `address` other shards should dial. The link checks the list every `refresh` milliseconds (1000 by default), connects to shards that joined and lets go of shards that left.

```ts twoslash
import { FileDiscovery, ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open({
  id: Number(Bun.env.SHARD),
  discovery: new FileDiscovery({ path: '/etc/game/shards.json' }),
  address: { hostname: '10.0.0.7', port: 7400 },
  secret: Bun.env.SHARD_SECRET ?? '',
})

link.events.on('join', (shard: number): void => {
  console.log(`shard ${String(shard)} joined`)
})

link.events.on('leave', (shard: number): void => {
  console.log(`shard ${String(shard)} left`)
})
```

If the shard listens somewhere else from where others dial, like `0.0.0.0` behind a load balancer, set `bind` too. `link.members.ids` holds the id of every shard right now, this one included, and `link.members.count` is how many there are.

| Discovery        | Where the list lives                                                      | Where ids come from                                          |
| ---------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `FileDiscovery`  | A JSON file of `{ id, address }` entries that you or a deploy tool update | The file                                                     |
| `DnsDiscovery`   | An SRV record, like a Kubernetes headless service                         | The number at the end of each host, like `game-3`            |
| `RedisDiscovery` | Redis keys that each shard claims and keeps alive                         | Each shard claims the lowest free id when you don't pass one |

With a Kubernetes StatefulSet, `DnsDiscovery` needs only the record name. A shard without an `id` reads it from its host name.

```ts twoslash
import { DnsDiscovery, ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open({
  discovery: new DnsDiscovery({ name: '_link._tcp.game.default.svc' }),
  address: { hostname: Bun.env.HOSTNAME ?? '', port: 7400 },
  secret: Bun.env.SHARD_SECRET ?? '',
})
```

`RedisDiscovery` uses Bun's Redis client. Give each cluster its own `cluster` name to share one Redis.

```ts twoslash
import { RedisClient } from 'bun'
import { RedisDiscovery, ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open({
  discovery: new RedisDiscovery({
    redis: new RedisClient(Bun.env.REDIS_URL),
    cluster: 'europe',
  }),
  address: { hostname: '10.0.0.7', port: 7400 },
  secret: Bun.env.SHARD_SECRET ?? '',
})
```

Ids go from 0 to 1023. With Redis, a shard that stops on purpose gives its id back in `close`, and a crashed one loses it when its lease runs out.

## Losing its place

Each discovery has a `lease` (10 seconds by default). If a shard goes that long without confirming its place in the list, or another process takes its id, the link fences it. It stops talking to the other shards, `link.members.isFenced` turns true and your `fence` listeners run once.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

declare const link: ShardLink
// ---cut---
link.events.on('fence', (): void => {
  console.error('This shard lost its place in the cluster')
  process.exit(1)
})
```

A fenced shard should stop and let your process manager start a fresh one. The other shards take over its zones as after a crash.

They wait half a lease, `discovery.grace`, before taking slots from a shard that dropped off a file or DNS list. Redis needs no wait, because a shard fences itself before its lease runs out for the others.

## Slots

`ShardSlots` hashes every key, like a zone name, into one of 4096 slots and tracks which shard serves each slot. Every shard agrees on it. A joining shard is handed slots a batch at a time until the load is even, and a leaving shard's slots are taken over by the rest.

A `SlotMover` tells the slots how to pack what lives in a slot, rebuild it on the new shard and clean up.

```ts twoslash
import { ShardLink, ShardSlots, type SlotMover } from '@netifyjs/netify'

type Zone = { players: string[] }

const zones = new Map<string, Zone>()

const inSlot = (slot: number): string[] =>
  [...zones.keys()].filter(
    (name: string): boolean => ShardSlots.slotOf(name) === slot,
  )

const mover: SlotMover = {
  pack: (slot: number): Uint8Array =>
    new TextEncoder().encode(
      JSON.stringify(
        inSlot(slot).map((name: string) => [name, zones.get(name)]),
      ),
    ),
  unpack: (_slot: number, bytes: Uint8Array): void => {
    const entries = JSON.parse(new TextDecoder().decode(bytes)) as [
      string,
      Zone,
    ][]

    for (const [name, zone] of entries) zones.set(name, zone)
  },
  release: (slot: number): void => {
    for (const name of inSlot(slot)) zones.delete(name)
  },
  restore: (): void => {},
  drop: (slot: number): void => {
    for (const name of inSlot(slot)) zones.delete(name)
  },
  weight: (slot: number): number =>
    inSlot(slot).reduce(
      (sum: number, name: string): number =>
        sum + (zones.get(name)?.players.length ?? 0),
      0,
    ),
}

const link = await ShardLink.open()
const slots = ShardSlots.of({ link, name: 'zones', mover })

const owner = slots.ownerOf('forest')
```

`ownerOf` gives the shard holding a key, or null if no running shard is known to have it. During a move it's still the old shard until the new one takes over. `owns` is true while this shard holds the key's slot. `slots.serves(ShardSlots.slotOf('forest'))` turns false while the slot is frozen, so check it before you change anything in there. On the shard that's handing it over, `await slots.whenSettled(ShardSlots.slotOf('forest'))` waits for the move to finish.

### What a move does

1. The old shard calls `pack` and stops changing the slot. If it can't be frozen yet, `pack` returns null and the move is retried a moment later.
2. The new shard calls `unpack` on the bytes. If it throws, the new shard turns the slot down and the old one calls `restore` and keeps serving it.
3. If it worked, the old shard calls `release`.

A slot is never served by two shards at once. During a move the old shard keeps the slot frozen, and stays frozen until it learns how the move went. A shard only takes over an unclaimed slot after every other shard says it doesn't hold it. Items and rooms can't get duplicated that way.

`drop` throws a slot away, like after a fence. Its players are disconnected and anything unsaved is gone.

### Balancing

Each shard reports every slot's `weight` to the others. One shard reads the numbers and moves the busiest slots off any shard above the average by more than `tolerance`.

| Option        | Default                            | What it changes                                                    |
| ------------- | ---------------------------------- | ------------------------------------------------------------------ |
| `balance`     | `true`                             | Whether busy slots move to quiet shards                            |
| `tolerance`   | `0.2`                              | How far above the average load a shard may sit                     |
| `interval`    | `2000`                             | Milliseconds between load reports                                  |
| `settle`      | `3000` with discovery, `0` without | How long the cluster has to stay still before free slots are taken |
| `concurrency` | `4`                                | How many moves one shard runs at a time                            |

### Taking a shard out

`drain` hands every slot to the other shards and resolves once the last one has gone. Call it before you stop a shard and its players carry on elsewhere. It waits 30 seconds at most, or pass your own limit in milliseconds. A slot whose `pack` keeps throwing stays behind with `Slots were left behind` logged, and the others take it over after the shard stops, as after a crash.

```ts twoslash
import { ShardLink, ShardSlots } from '@netifyjs/netify'

declare const link: ShardLink
declare const slots: ShardSlots
// ---cut---
import { Cluster } from '@netifyjs/netify'

Cluster.onStop(async (): Promise<void> => {
  await slots.drain()
  slots.close()
  await link.close()
})
```

`slots.stats` counts slots held, moving, sent, received, taken over, turned down and dropped.

## Rolling upgrades

Connecting shards agree on the newest link protocol version they both speak, so you can upgrade shards one at a time while the cluster runs. Only versions with nothing in common fail, with `Link version does not match`. `link.members.versionOf(shard)` gives the version a connection agreed on.

The handshake signs the version, so nobody in between can force an older one.

Run every shard on the same runtime. Bun and Node.js pack messages differently, so a link between them is refused with `Link format does not match`.

## Next

- [Inspector](/production/inspector) to watch slots and players move
- [Deploying](/production/deploying)
