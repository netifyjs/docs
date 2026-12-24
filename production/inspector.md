---
title: Inspector
description: 'Run your server with a page that shows its connections, pipelines, traffic and problems.'
---

# Inspector

Start your server through the inspector and open the address it prints:

```sh
bunx @netifyjs/inspector ./src/main.ts
```

```
Inspector is on http://127.0.0.1:7100/
```

Your code stays the same. It finds every server, world, cluster and shard link your code opens, on Bun and on Node. `@netifyjs/protocol` is optional.

## Pages

| Page        | Shows                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| Overview    | Problems, connections, processor, memory and traffic both ways                                                |
| Processes   | Every worker, shard and thread, the links between them, slots, pools, gateways, and who moved where           |
| Connections | Every TCP, WebSocket and UDP connection with its address, traffic and backlog                                 |
| Packets     | Each packet class with its rate, size, handler time and failures. Open one to read the latest, field by field |
| World       | A map of every entity, live fields, tick time, and what each field costs                                      |

**Packets** needs a [`ProtocolServer`](/protocols/servers) and **World** needs a [`SyncWorld`](/protocols/entities). They're hidden without one.

**Pause** freezes the numbers so you can read them.

## Look at one connection

Click a connection to see:

- its handlers in pipeline order, and which ones read or write
- the last 100 reads and writes, as text or hex
- its packets in place of raw bytes, on a `ProtocolServer`
- what it sees in its world, and where it is on the map

The Packets and World pages narrow down to it too.

## Problems

| Problem               | Shows up when                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------- |
| Slow connections      | Over 64 KB or 64 reliable UDP messages are waiting for them                               |
| Far connections       | Their ping is over 200 ms                                                                 |
| Failing handlers      | A packet handler throws, with the message                                                 |
| Blocking handlers     | A packet handler runs for over 10 ms without a break                                      |
| Slow ticks            | They take over half the time between ticks                                                |
| Heavy fields          | A field takes a quarter of a world's bytes and 3 bytes an update                          |
| Workers that are down | A cluster is about to start one again                                                     |
| Broken links          | A shard can't be reached, drops messages or fails requests                                |
| Threads out of room   | A [connection thread](/scaling/workers#connection-threads) is down or uses its whole core |
| Full pools            | A worker pool turns jobs away                                                             |

## Name your connections

A connection goes by its address until you give it a name:

```ts twoslash
import { AttributeKey, ServerBootstrap } from '@netifyjs/netify'

const nickname = new AttributeKey<string>('nickname')

const server = await new ServerBootstrap()
  .options({ nameOf: (channel) => channel.attributes.get(nickname) })
  .childHandler((channel) => {
    channel.attributes.set(nickname, 'ada')
  })
  .bind({ port: 7000 })
```

| You use              | Where `nameOf` goes                                     | Without it          |
| -------------------- | ------------------------------------------------------- | ------------------- |
| `ServerBootstrap`    | `options`                                               | The address         |
| `WebSocketBootstrap` | `options`                                               | The address         |
| `ReliableBootstrap`  | `options`, and it gets a peer                           | The address         |
| `ProtocolServer`     | Next to `protocol` in `listen`, and it gets the session | `session.user.name` |

The other names come from your code too:

| On the page          | In your code                          |
| -------------------- | ------------------------------------- |
| World                | The `name` option on `SyncWorld.of`   |
| Entities and packets | The class name                        |
| Place on the map     | The `at` option on `SyncWorld.of`     |
| Solid shapes         | Entities a player follows with `near` |

```ts twoslash
import { Entity, Field, SyncWorld, type Protocol } from '@netifyjs/protocol'
class Player extends Entity.of({ x: Field.float32(), y: Field.float32() }) {}
declare const protocol: Protocol
// ---cut---
const world = SyncWorld.of(protocol, {
  name: 'overworld',
  at: (entity) => (entity instanceof Player ? entity : null),
})
```

## Clusters and shards

There's one page for the whole server. Everything Netify starts for you joins it:

| You use                                                    | The page shows                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [`Cluster`](/scaling/clustering)                           | Each worker with its load and memory, crashes and restarts                            |
| [`WorkerGroup`](/scaling/workers#workergroup)              | Each thread, the same way                                                             |
| [`ShardLink`](/scaling/sharding)                           | Traffic from each shard to each other one, and which can't be reached                 |
| [`ShardSlots`](/scaling/membership#slots)                  | How many slots each shard holds, and how many are moving                              |
| [`ShardRouter`](/scaling/sharding#routing-requests-by-key) | Requests asked and answered, retries, failures, and messages sent, dropped or waiting |
| [`WorkerPool`](/scaling/workers#workerpool)                | Jobs running, waiting, done and failed                                                |
| [`Gateway`](/scaling/games#gateways)                       | Topics, publishes, deliveries and dropped frames                                      |

Numbers on the other pages are for all processes together. Click a process to see only that one.

Pick a connection and the page stays with that player when they move to another shard.

### Other machines

Give the machine with the page a token and a port for the others:

```sh
bunx @netifyjs/inspector --agents 7099 --token "$TOKEN" ./src/main.ts
```

Then start the server on each of the others with `--join`:

```sh
bunx @netifyjs/inspector --join 10.0.0.5:7099 --token "$TOKEN" ./src/main.ts
```

The connection is encrypted with TLS, using keys made from the token. There are no certificates to set up, and a wrong token is turned away. The page itself stays on `127.0.0.1`.

A server that can't reach the page runs as usual and keeps trying.

## Options

They go before the file. Anything after it goes to your server.

| Option          | Default     | What it does                                      |
| --------------- | ----------- | ------------------------------------------------- |
| `-p`, `--port`  | `7100`      | Port for the page, or the next free one           |
| `--host`        | `127.0.0.1` | Interface for the page                            |
| `--token`       | none        | What visitors have to know, 16 characters or more |
| `--agents`      | none        | Port where servers on other machines join         |
| `--join`        | none        | Joins the page at `host:port`                     |
| `-w`, `--watch` | off         | Restarts the server after a change                |
| `--runtime`     | automatic   | `bun` or `node`                                   |

## From code

```ts
import { Inspector } from '@netifyjs/inspector'

const inspector = await Inspector.listen({ port: 7100 })
inspector.serve(server).add('overworld', world)
```

`serve` takes what any `bind` gives you, or a `ProtocolServer`. On a `ReliableBootstrap` that's `channel`.

`close()` takes the page down, and `delete(name)` takes a world off it.

## On a live server

The page can't change anything, but it shows every packet, every field and raw bytes. It only answers to this machine. Any other `--host` needs a `--token`, which you pass once as `/?token=...`.

The page is plain HTTP, and an SSH tunnel is the safest way in:

```sh
ssh -L 7100:127.0.0.1:7100 my-server
```

- Servers and worlds are only watched while a page is open, and bytes are only kept for the connection you picked.
- TLS traffic shows up decrypted, and only the first 256 bytes of each read or write are kept.
- The list has 100 connections at a time. Search looks through all of them.
- Ping is only known on reliable UDP.
- Packet sizes are averages over up to 20 packets of each class a second.
- With many players, costs over everyone come from some of the frames, and the page says so. A picked player's costs are exact.
- The map shows 5,000 entities at most.

## Build your own

Every server you bind has a `probe()`:

```ts twoslash
import type { ServerChannel } from '@netifyjs/netify'
declare const server: ServerChannel
// ---cut---
const probe = server.probe()

setInterval(() => {
  for (const connection of probe.connections()) {
    const { name, address, received, sent } = connection.read(1)
    console.log(name ?? address, received, sent)
  }
}, 1000)
```

`probe.threads()` gives the connections, load and restarts of each [connection thread](/scaling/workers#connection-threads).

`tap()` on a connection starts keeping its bytes, `bytes` has the latest and `handlers()` lists its pipeline.

There's one on a `ProtocolServer` for packets and one on a world too:

```ts twoslash
import type { ProtocolServer, SyncWorld } from '@netifyjs/protocol'
declare const server: ProtocolServer
declare const world: SyncWorld
// ---cut---
const packets = server.probe()
const probe = world.probe()

setInterval(() => {
  console.log(packets.packets(), probe.stats())
}, 1000)
```

`end()` stops a probe. Sending costs nothing extra without one.

## Next

- [Entities](/protocols/entities), and what they cost
- [Metrics](/scaling/metrics) for dashboards and alerts
