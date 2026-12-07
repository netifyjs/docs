---
title: Sharding game worlds
description: 'Split a game world over processes with ShardMap and ShardLink. Each shard gets its own port, and players move between shards with a token.'
---

# Sharding

[Clustering](/scaling/clustering) hands each new connection to whichever process the kernel picks. That works when any process can serve any player, but a game world usually needs more control. Players in the same zone have to be in the same process to see each other and share one `ChannelGroup`. Sharding fixes this by giving each process (a shard) its own part of the world and its own port.

Two classes do the work:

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

Shard 0 listens on 7000, shard 1 on 7001 and so on. Leave `reusePort` off, because each shard needs a port of its own.

Pick ports below 32768. Linux hands out 32768 and up to outgoing connections, and if one of those grabs a shard's port while the shard is down, the shard can't bind when it restarts. To deploy new code, use `cluster.reload('stop-first')`, which lets each shard free its port before its replacement binds.

## Finding a zone's shard

`shardOf` takes a zone id or name and returns the shard that owns it. Every process that builds the map with the same settings gets the same answer. A login server can use that to tell players where to connect.

```ts twoslash
import { ShardMap } from '@netifyjs/netify'

const shards = new ShardMap({ count: 4, port: 7000 })

shards.shardOf('forest')
shards.portFor('forest')
shards.shardOf(12)
```

Numeric ids go round the shards in turn, so zone 12 lands on shard 0 and zone 13 on shard 1. Names are hashed.

## Messages

Shards often need to tell each other things, like a chat message for a player on another shard. `send` goes to one shard and `broadcast` goes to all the others. Each listener gets the data along with the id of the shard it came from.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()

link.on('chat', (data: unknown, from: number): void => {
  console.log(`shard ${String(from)} says`, data)
})

link.send(2, 'chat', { text: 'hello' })
link.broadcast('chat', { text: 'server restarting soon' })
```

Data is copied with structured clone, the same way `postMessage` copies it. Plain objects, arrays, `Uint8Array` and `Map` arrive intact, but class instances turn into plain objects.

If a listener throws, the others still run. The link logs `Shard listener failed` and carries on, and you can pass a `logger` to `ShardLink.open` to send those reports somewhere other than the console.

Messages can be lost. A message for a shard that's down, or for one that already has more than `maxBacklog` bytes waiting, is dropped. `send` returns false when that happens, and `broadcast` returns how many shards it reached. Check those results wherever a lost message would leave the two shards out of step.

## Raw bytes

When a payload is already encoded, like a frame on its way to a socket on another shard, `sendBytes` sends it without the structured clone step.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()

link.onBytes('frames', (bytes: Uint8Array, from: number): void => {
  console.log(`shard ${String(from)} sent ${String(bytes.length)} bytes`)
})

const queued = link.sendBytes(2, 'frames', Uint8Array.of(1, 2, 3))
```

Bytes arrive in the order they were sent, and stay in order with anything you `send` to the same shard. Like `send`, `sendBytes` returns false when the shard is down or backed up. Each topic has a single listener, which `offBytes` removes.

## Requests

Sometimes one shard needs an answer from another, like whether a player is online. `request` asks a shard and waits, and `handle` sets up the shard that answers. A responder can return a value or a promise, and if it throws, the request rejects with the same message.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()

const online = new Set<string>(['ana'])

link.handle('online', (name: unknown): boolean => online.has(String(name)))

const found = await link.request<boolean>(3, 'online', 'ana')
```

After 5 seconds without an answer, a request fails with `Request timed out`. If the target process isn't running at all, it fails with `Shard is down` straight away. You can change the wait with `timeout` on the link.

## Moving a player

When a player walks into a zone that belongs to another shard, they have to move there along with their state. It takes four steps:

1. The old shard calls `handoff`, which keeps a copy of the player's state and returns a token.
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
const token = link.handoff(target, player)

const arrived = await link.claim<Player>(token)
```

`claim` works once per token, and only on the shard the player was sent to. After that, or once 30 seconds have passed, it returns null. `handoffTimeout` on the link changes the time limit.

`handoff` copies the state at the moment you call it, so changes you make to the object afterwards don't travel with the player.

The old shard stays in charge of the player until the new shard confirms they've arrived, and keeps their state until then. If `claim` returns null or rejects, send the player back to the old shard with the same token and call `recall` there.

```ts twoslash
import { ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()

type Player = { name: string; x: number; y: number }

declare const token: string
// ---cut---
const player = await link.recall<Player>(token)
```

Whichever of `claim` and `recall` reaches the old shard first gets the player, and the other gets null. That way a player can't end up on two shards, even if the network between them drops.

If the new shard claimed the player and then crashed, `recall` waits for it to restart and then gives the player back. If the new shard stays unreachable for the whole request `timeout`, `recall` rejects with `Shard is down`. The old shard has no way to tell a dead shard from a cut cable.

## Stopping a shard

A shard has to stay up until every player it handed off has been claimed, because it's holding their state. Wait for `drain` before you close the link.

```ts twoslash
import { Cluster, ShardLink } from '@netifyjs/netify'

const link = await ShardLink.open()
// ---cut---
Cluster.onStop(async (): Promise<void> => {
  await link.drain()
  await link.close()
})
```

`drain` resolves once every handed off player has arrived, been recalled or timed out.

## When a shard crashes

`Cluster` brings a crashed shard back straight away, but the new process starts empty. Its players are disconnected, and when they reconnect it has never heard of them. Keep anything you can't afford to lose, like inventory, in a database and load it when the player rejoins.

As soon as the connection to a dead shard drops, requests to it fail with `Shard is down` and anything still queued for it is thrown away.

`watch` calls you back with a shard's id each time the connection to it is lost. That's the place to clear out whatever you were holding for it, like players waiting on a reply. `unwatch` removes the callback.

```ts
link.watch((shard: number): void => {
  console.log(`lost shard ${String(shard)}`)
})
```

This is what happens to a player in the middle of a move when a shard crashes:

| What crashed                                  | What happens to the player                                                                                                                     |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| The new shard, before it was reached          | `handoff` still works, because it never talks to the new shard. The player can't connect or `claim` returns null, and `recall` puts them back. |
| The old shard, before the claim               | The player goes down with it like everyone else there, and `claim` rejects with `Shard is down`.                                               |
| The new shard, partway through a claim        | `recall` brings the player back to the old shard.                                                                                              |
| The new shard, after the player fully arrived | The player lives there now and goes down with it like everyone else.                                                                           |

Recalling after a crash relies on each shard address belonging to one live process. `Cluster` only restarts a shard once the old process has gone. If you run shards yourself, don't start a replacement on the same address while the old one might still be running.

The `chaos` benchmark tests all of this. Bots walk between zones and compare their state after every handoff, while random shards get killed with `SIGKILL`. One run had 2000 players on 4 shards for 30 seconds, with a shard killed every second and almost every step crossing into another shard. That came to about 440,000 handoffs at a 7 ms median, and in that time:

- a few thousand were caught by a kill on the new shard and recalled by the old one
- a few hundred were waiting on an old shard that got killed, and went down with it
- under 100 had finished arriving when their new shard was killed

The last two are no different from any other crash. Disconnected players were back in about 250 ms, and across the whole run no state came back wrong and nobody turned up on two shards.

## Gateways

If you'd rather keep the whole world in one process, a [`Gateway`](/scaling/games#gateways) spreads only the socket writes over the other shards.

## Across machines

By default each shard listens on a Unix socket named after its cluster, and shards connect to each other the first time they send something. To spread a world over several machines, give every shard the same list of addresses and its own `id`. Each shard listens on its own entry in the list and connects to the others.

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

`send`, `request` and `handoff` work as they do on one machine. Requests to a shard that can't be reached fail with `Shard is down`, and the next message tries to connect again. If nothing listens at its address, the error is a `ShardStoppedError`.

### Securing the links

Give every shard the same `secret`. A link has to prove it holds the secret before any of its messages get through, and frames between machines are encrypted and checked with AES-256-GCM. A shard with the wrong secret, or none, gets `Secret does not match`, and a frame that's been tampered with closes the connection.

If another machine can reach a shard's address, `open` throws `Secret is missing` until you set one. You can pass `insecure: true` to run plain links anyway, but keep those on a private network. Loopback addresses don't need a secret.

Inside one `Cluster` you don't need to set a secret yourself. The cluster makes one when it starts and its workers pick it up. Those links run over Unix sockets and aren't encrypted, because they never leave the machine.

### Versions

When two shards connect, they agree on the newest version of the link protocol they both speak, which lets you upgrade shards one at a time. See [Rolling upgrades](/scaling/membership#rolling-upgrades).

### Shards that come and go

A fixed `peers` list suits a cluster you size once. To add and remove shards while it runs, and move zones between them with their players still connected, see [Adding and removing shards](/scaling/membership).

## Watching it

`link.stats` keeps running counts of:

- messages sent and received
- requests, and how many failed
- connections made, dropped and refused
- handoffs made, claimed, recalled and expired
- `departing`, the handed-off players still waiting to arrive
- `shed`, messages dropped for a shard that was down or over its `maxBacklog`

To export them, see [Metrics](/scaling/metrics).

## Cost

Messages sent in the same tick go out together as one frame per shard. On the benchmark machine, two shards on one host passed about 3.3 million messages a second in one direction. With 256 requests in flight they answered about 740,000 a second, and a single request waiting on its reply took about 15 µs. That leaves plenty of room for handoffs, chat, lookups and events between zones. Game state that changes every tick should still stay inside the shard that owns it.

Outside a cluster and without `peers`, `ShardLink` runs as a lone shard 0 and delivers messages to itself in the same process. That lets the same code run on your laptop and on a server with 16 shards.

## Next

- [Game servers](/scaling/games) for the tick loop each shard runs
- [Deploying](/production/deploying)
