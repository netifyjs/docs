---
title: Adding and removing shards
description: 'Grow and shrink a sharded cluster while it runs, with discovery through a file, DNS or Redis, slots that move with their players, load balancing and rolling upgrades.'
---

# Adding and removing shards

With a fixed list of [shards](/scaling/sharding), every shard has to know every other one before it starts, and a zone always lives on the same shard. To add a machine for a busy evening and take it away again, shards need to find each other while they run. Zones also need to move between them without kicking anyone off.

## Finding shards

Pass a `discovery` in place of `peers`, along with the `address` other shards should use to reach this one. The link checks the list every `refresh` milliseconds (1000 by default), connects to shards that joined and lets go of shards that left.

```ts twoslash
import { FileDiscovery, ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open({
  id: Number(Bun.env.SHARD),
  discovery: new FileDiscovery({ path: '/etc/game/shards.json' }),
  address: { hostname: '10.0.0.7', port: 7400 },
  secret: Bun.env.SHARD_SECRET ?? '',
})

link.onJoin((shard: number): void => {
  console.log(`shard ${String(shard)} joined`)
})
link.onLeave((shard: number): void => {
  console.log(`shard ${String(shard)} left`)
})
```

If the shard listens on a different address from the one others dial, like `0.0.0.0` behind a load balancer, set `bind` as well. `link.members` holds the ids of every shard in the cluster right now, this one included, and `link.count` is how many there are.

Netify comes with three kinds of discovery.

| Discovery        | Where the list lives                                                      | Where ids come from                                          |
| ---------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `FileDiscovery`  | A JSON file of `{ id, address }` entries that you or a deploy tool update | The file                                                     |
| `DnsDiscovery`   | An SRV record, like a Kubernetes headless service                         | The number at the end of each host, like `game-3`            |
| `RedisDiscovery` | Redis keys that each shard claims and keeps alive                         | Each shard claims the lowest free id when you don't pass one |

With a StatefulSet in Kubernetes, `DnsDiscovery` needs only the record name. A shard that isn't given an `id` reads it from its own host name.

```ts twoslash
import { DnsDiscovery, ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open({
  discovery: new DnsDiscovery({ name: '_link._tcp.game.default.svc' }),
  address: { hostname: Bun.env.HOSTNAME ?? '', port: 7400 },
  secret: Bun.env.SHARD_SECRET ?? '',
})
```

`RedisDiscovery` uses Bun's own Redis client, and you can point several clusters at one Redis by giving each a different `cluster` name.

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

Ids go from 0 to 1023. With Redis, a shard that stops on purpose gives its id back in `close`, and one that crashed loses it once its lease runs out.

## Losing its place

A shard that can't see itself in the list can't be sure the others still count it in. It might have been cut off from Redis, or a deploy tool might have taken it out. Each discovery has a `lease` (10 seconds by default). If a shard goes that long without confirming its place, or another process takes its id, the link fences it: it stops talking to the other shards and calls your `onFence` listeners once. `link.isFenced` turns true at the same moment.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

declare const link: ShardLink
// ---cut---
link.onFence((): void => {
  console.error('This shard lost its place in the cluster')
  process.exit(1)
})
```

A fenced shard should stop and let your process manager start a fresh one. Its zones are taken over by the other shards, the same way they would be after a crash.

The other shards don't take its slots the moment it drops off the list. A file or DNS list can lose a shard before that shard reads the list again. They wait half a lease first, which is `discovery.grace`. Redis needs no wait, because a shard fences itself before its lease runs out for the others.

## Slots

A `ShardMap` gives each zone a fixed shard, which stops working once shards come and go. `ShardSlots` hashes every key, like a zone name, into one of 4096 slots and keeps track of which shard serves each slot. Every shard agrees on that, and when a shard joins it's handed slots a batch at a time until the load is even. When one leaves, the others take its slots over.

You tell the slots how to move what lives in them with a `SlotMover`. It has to pack a slot into bytes, rebuild it on the new shard, and clean up afterwards.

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

`ownerOf` gives the shard serving a key, or null while its slot is on the move. If it's null, wait a moment and ask again before you send a player anywhere. `owns` is true while this shard holds the key's slot.

### What a move does

When a slot moves, the old shard calls `pack` and stops changing anything in it. If the slot is in the middle of something and can't be frozen yet, `pack` returns null and the move is tried again a moment later. The bytes go to the new shard, which calls `unpack`. If `unpack` throws, the new shard turns the slot down, the old one calls `restore` and carries on serving it. If it worked, the old shard calls `release` to let go.

A slot is never served by two shards at once. While a move is in flight the old shard keeps the slot frozen, and if it can't find out how the move went, it stays frozen until it can. A shard only takes over a slot nobody's moving to it after every other shard has said it doesn't hold it. Two shards never both think they own a zone, and items and rooms can't get duplicated that way.

`drop` throws a slot away, like after the shard was fenced. Players in them get disconnected and whatever wasn't saved is gone, the same as after a crash.

::: tip
The protocols in `@netifyjs/protocol` write the mover for you, players and sockets included. See [Protocols across cores](/protocols/scaling#adding-and-removing-shards).
:::

### Balancing

Every couple of seconds each shard tells the others how busy each of its slots is, using `weight`. One shard looks at the numbers, and if a shard is more than 20% above the average, it moves some of that shard's busiest slots to quieter ones. You can change the margin with `tolerance`, how often loads are reported with `interval`, and turn balancing off with `balance: false`.

| Option        | Default                            | What it changes                                                    |
| ------------- | ---------------------------------- | ------------------------------------------------------------------ |
| `balance`     | `true`                             | Whether busy slots move to quiet shards                            |
| `tolerance`   | `0.2`                              | How far above the average load a shard may sit                     |
| `interval`    | `2000`                             | Milliseconds between load reports                                  |
| `settle`      | `3000` with discovery, `0` without | How long the cluster has to stay still before free slots are taken |
| `concurrency` | `4`                                | How many moves one shard runs at a time                            |

### Taking a shard out

`drain` hands every slot this shard holds to the others and resolves once the last one has gone. Call it before you stop a shard, and its players carry on somewhere else. It waits 30 seconds at most, and you can pass a different limit in milliseconds. A slot whose mover keeps throwing in `pack` stays behind, the shard logs `Slots were left behind`, and once it stops the other shards take those slots over the same way they would after a crash.

```ts twoslash
import { Cluster, ShardLink, ShardSlots } from '@netifyjs/netify'

declare const link: ShardLink
declare const slots: ShardSlots
// ---cut---
Cluster.onStop(async (): Promise<void> => {
  await slots.drain()
  slots.close()
  await link.close()
})
```

`slots.stats` counts slots held, moving, sent, received, taken over, turned down and dropped.

## Rolling upgrades

When two shards connect, they agree on the newest version of the link protocol they both speak. You can replace shards one at a time with a newer Netify and the cluster keeps running. Only two versions that have nothing in common fail to connect, with `Link version does not match`. `link.versionOf(shard)` says which version a connection agreed on.

The handshake signs the version too. Nobody between two shards can talk them down to an older one.

## Next

- [Protocols across cores](/protocols/scaling) for SmartFox and Photon zones that move with their players
- [Deploying](/production/deploying)
