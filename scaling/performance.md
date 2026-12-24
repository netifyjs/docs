---
title: Performance and benchmarks
description: 'Netify measured against Netty, ZeroMQ, gRPC, Moleculer, NestJS, Colyseus and Socket.IO, with the commands to run the benchmarks yourself.'
---

# Performance

## The machine

Every number here comes from one machine. Run the benchmarks on your own hardware before you plan capacity.

| Part     | What                                    |
| -------- | --------------------------------------- |
| CPU      | AMD Ryzen 7 7800X3D                     |
| OS       | Fedora Linux 45, kernel 7.3             |
| Runtimes | Bun 1.4.5, Node.js 24.20.0              |
| Messages | 64 bytes unless it says otherwise       |
| Load     | Bun load generators on the same machine |

It's a desktop on bare Linux. Traffic goes over loopback, and the load generators take cores the server could have used.

## Against other frameworks

Each server in [netifyjs/benchmarks](https://github.com/netifyjs/benchmarks) is written the way its framework's docs show, and one Bun load generator drives them all. Figures are the median of three runs. Netify is measured on both Bun and Node 24. ZeroMQ runs on Node 24 because its native addon won't load in Bun. Netty runs on Java 21. Everything else runs on Bun with compression off.

Striped bars are raw APIs like `Bun.listen` and `node:net`, with no framing, routing or connection handling. They show the upper limit.

### TCP

Each client sends its next batch in one write.

<BenchChart group="tcp" title="TCP echo on one core" :baselines="['Bun.listen', 'node:net']" caption="64 clients with 32 length framed messages in flight" />

Netify's server runs a length field decoder, a prepender and an echo handler. It reached 88% of a hand-written `Bun.listen` server doing the same framing, about 29 times ZeroMQ and 37 times NestJS.

On 4 cores Netify runs 4 processes through [`Cluster`](/scaling/clustering), Netty runs 4 event loops in one JVM, and `node:net` and perfect-net use `node:cluster`.

<BenchChart group="tcpcores" title="TCP echo on 4 cores" :baselines="['Bun.listen', 'node:net']" caption="160 clients from ten load processes, 32 messages in flight" />

### Netty

The server is Netty 4.2.21 on Java 21 with native epoll, the same three handlers and void promises for writes. It's in [`Server.java`](https://github.com/netifyjs/benchmarks/blob/main/frameworks/servers/tcp/netty/Server.java). It gets 5 seconds of warm-up against 1 for the rest, and the JVM runs with default flags.

Netify came out about 2.3 times ahead of Netty on one core and 2.0 times on four. It's one test of small messages over loopback, and Netty has years of tuning for real network cards. On that hardware the gap could shrink or flip, so measure your own workload before you move off Netty.

perfect-net runs every message through the stream and effect machinery of `@spilne/perfect-core`, which costs a lot on tiny messages. Its strengths are typed messages and testing against a simulated network.

### WebSocket

<BenchChart group="websocket" title="WebSocket echo on one core" :baselines="['uWebSockets.js', 'ws']" caption="64 clients with 32 binary messages in flight" />

On 4 cores Netify uses [`Cluster`](/scaling/clustering), `ws` and Socket.IO use `node:cluster`, and Colyseus runs one process per port so each room stays in a single process.

<BenchChart group="websocketcores" title="WebSocket echo on 4 cores" :baselines="['uWebSockets.js', 'ws']" caption="160 clients from ten load processes, 32 binary messages in flight" />

The broadcast test runs for three seconds. On Bun, Netify publishes to a native topic that copies the frame to each socket in native code. On Node, Netify writes the encoded frame straight to each socket through its own WebSocket server. Colyseus and Socket.IO loop over their sockets in JavaScript. Broadcast results vary by about 20% between runs.

<BenchChart group="websocket" kind="broadcast" title="Room broadcast" unit="deliveries/s" :baselines="['uWebSockets.js', 'ws']" caption="One room of 1000 clients, counted on arrival" />

### UDP and HTTP

There's no close match to compare against for UDP or plain HTTP, so these sit next to the raw APIs. Netify matches a raw `Bun.udpSocket` server that batches its replies the same way.

<BenchChart group="udp" title="UDP echo" :baselines="['Bun.udpSocket', 'node:dgram']" caption="64 sockets with 32 datagrams in flight" />

HTTP pipelines `GET /` requests, like the TechEmpower plaintext test. The server runs `HttpServerCodec`, `HttpObjectAggregator` and a handler that checks the method and path.

<BenchChart group="http" title="HTTP plaintext on one core" unit="req/s" :baselines="['Bun.serve', 'node:http']" caption="64 keep-alive connections with 16 pipelined requests" />

<BenchChart group="httpcores" title="HTTP plaintext on 4 cores" unit="req/s" :baselines="['Bun.serve', 'node:http']" caption="160 keep-alive connections from ten load processes, 16 pipelined requests" />

### Running it

```sh
git clone https://github.com/netifyjs/benchmarks
cd benchmarks
bun install
BENCH_LOADS=6 bun run frameworks
```

For a local copy of Netify, see the README in that repository.

Pass a group name to run one group: `tcp`, `udp`, `http`, `websocket`, `tcpcores`, `httpcores` or `websocketcores`. Pass a list like `tcp/netify,tcp/netty` to pick servers, or `tcp/netify:node` to pick one runtime.

| Variable     | Default        | What it does                       |
| ------------ | -------------- | ---------------------------------- |
| `BENCH_RUNS` | 3              | Runs that go into each median      |
| `NODE_BIN`   | `node` on PATH | The `node` the Node servers run on |

Results go to `frameworks/results.json`, which this site reads at build time. Netty needs Java 21 and its jars, which the setup script fetches from Maven Central.

```sh
bun frameworks/servers/tcp/netty/setup.ts
JAVA_BIN=/path/to/java bun run frameworks tcp/netty,tcpcores/netty
```

## Across cores

Netify runs as 4 processes sharing one port through [`Cluster`](/scaling/clustering), with ten load processes driving 160 connections.

| Test           | Bun 1 core  | Bun 4 cores | Node 1 core | Node 4 cores |
| -------------- | ----------- | ----------- | ----------- | ------------ |
| TCP echo       | 5.59M msg/s | 18.0M msg/s | 3.75M msg/s | 13.6M msg/s  |
| UDP echo       | 315k msg/s  | 1.06M msg/s | 157k msg/s  | 547k msg/s   |
| HTTP plaintext | 1.28M req/s | 4.13M req/s | 746k req/s  | 2.68M req/s  |
| WebSocket echo | 3.21M msg/s | 11.4M msg/s | 2.19M msg/s | 7.76M msg/s  |

With the load on the same machine, 4 cores give a little over three times one core across TCP, UDP, HTTP and WebSocket. UDP runs one port per worker.

## Between shards

Two shards on one machine, linked by [`ShardLink`](/scaling/sharding) over Unix sockets.

| Test                             | Result       |
| -------------------------------- | ------------ |
| Messages, one way                | About 3.3M/s |
| Requests with 256 in flight      | About 740k/s |
| One request waiting on its reply | About 15 µs  |

Messages sent in the same tick go out as one frame per shard.

## Threads and offloading

| Setup                               | Result                 |
| ----------------------------------- | ---------------------- |
| 4 `WorkerGroup` threads, framed     | Level with 4 processes |
| 200 µs of work per message, inline  | 5.0k/s                 |
| Same, `OffloadHandler` on 4 workers | 19.6k/s                |
| Same, on 8 workers                  | 39.0k/s                |

Both setups are on the [Worker threads](/scaling/workers) page.

### Connection threads

Echo on Bun 1.5.0 with 128 clients and no framing, with and without [`threads: 4`](/scaling/workers#connection-threads):

| Test                              | One thread  | `threads: 4` |
| --------------------------------- | ----------- | ------------ |
| TCP, 16 messages in flight        | 2.87M msg/s | 9.09M msg/s  |
| WebSocket, 16 messages in flight  | 2.11M msg/s | 4.78M msg/s  |
| UDP, 16 messages in flight        | 257k msg/s  | 897k msg/s   |
| TCP, one client, round trip       | 14 µs       | 14 µs        |
| WebSocket, one client, round trip | 14 µs       | 14 µs        |
| UDP, one client, round trip       | 16 µs       | 18 µs        |

A WebSocket game with 6,000 players, 20 ticks a second and 3 messages of 200 bytes to each player per tick:

| Test                                  | One thread | `threads: 4` |
| ------------------------------------- | ---------- | ------------ |
| Rooms of 50, median delivery          | 14.3 ms    | 4.4 ms       |
| Rooms of 50, 99th percentile          | 28 ms      | 9 ms         |
| Own messages, sending a tick          | 33 ms      | 4.8 ms       |
| Rooms of 50, processor on your thread | 44%        | 23%          |
| Rooms of 50, processor on all of them | 45%        | 94%          |

## WebSocket

Netify's two WebSocket setups on the `websocket` benchmark, which drives one server with a lighter load than the framework suite.

| Server                                       | Echo          |
| -------------------------------------------- | ------------- |
| Netify `WebSocketBootstrap` (native)         | About 0.91M/s |
| Netify JavaScript codec on `ServerBootstrap` | About 0.91M/s |

Bare `Bun.serve` got the same. The load generator holds all three back.

Broadcasting to a room of 1000 sockets, native topics reached about 1.8M deliveries a second in the `fanout` benchmark. The framework suite pushes harder and got 5.6M on Bun and 4.0M on Node, against 320k for `ws`.

## Reliable UDP

| Test                                         | Result                        |
| -------------------------------------------- | ----------------------------- |
| One process, no loss                         | About 1.55M/s                 |
| One process, 5% simulated loss               | About 1.30M/s                 |
| Same, with congestion control                | About 1.30M/s                 |
| Median round trip                            | 17 µs                         |
| One process, encrypted                       | About 1.20M/s                 |
| 4000 peers at 30 Hz, load in other processes | About 112k/s on 77% of a core |

In the 4000 peer run each echoed message cost 6.9 µs of CPU, about half of it in the kernel.

## Game ticks

`mmo` runs 5000 TCP players in zones of 50 at 20 ticks a second. Each tick builds a snapshot per zone and sends it with `ChannelGroup.broadcast`.

| Shards | Median tick |
| ------ | ----------- |
| 1      | 0.7 ms      |
| 4      | 0.2 ms      |

A tick at 20 Hz has 50 ms. One shard used just under half a core, more than half of it on kernel writes, one per player per tick. With four shards each used under 15% of a core.

`mmo:gateway` keeps the world in one process and moves the sockets to gateway processes. Clients time each snapshot from the start of the tick until it arrives.

| Players | Layout               | Delivery, median | Delivery, p99 |
| ------- | -------------------- | ---------------- | ------------- |
| 5000    | One process          | 12 ms            | 25 ms         |
| 5000    | World and 4 gateways | 4 ms             | 8 ms          |
| 10000   | One process          | 31 ms            | 64 ms         |
| 10000   | World and 4 gateways | 9 ms             | 17 ms         |

Each row is the median of three runs. With gateways the world process used 3 to 4% of a core.

`BENCH_REACH=1` puts each player in their own zone and the two either side. Gateways still send one write per player per tick. With it on, 5000 players with 4 gateways had a delivery p99 of 10 to 15 ms. Both layouts are under [Gateways](/scaling/games#gateways).

## Protocols

`protocol` measures `@netifyjs/protocol` against a hand-written binary server on Netify, with 10 rooms of 20 players and 4 messages in flight per player.

| Format      | Echo       | Share of bare | Room chat   | Share of bare |
| ----------- | ---------- | ------------- | ----------- | ------------- |
| Bare binary | 831k msg/s | 100%          | 7.42M msg/s | 100%          |
| Binary      | 792k msg/s | 95%           | 7.33M msg/s | 99%           |
| MessagePack | 763k msg/s | 92%           | 6.84M msg/s | 92%           |
| JSON        | 745k msg/s | 90%           | 6.71M msg/s | 91%           |
| XML         | 740k msg/s | 89%           | 6.64M msg/s | 90%           |

Room chat counts deliveries through `PacketGroup`, which encodes each packet once per room.

## Shared ring buffer

`ring` compares `SharedRingBuffer` against `Worker.postMessage` between two threads in Bun.

| Frame size | `SharedRingBuffer` | `postMessage` | Speedup |
| ---------- | ------------------ | ------------- | ------- |
| 64 B       | 16.2M msg/s        | 1.95M msg/s   | 8.3x    |
| 1 KiB      | 7.77M msg/s        | 1.43M msg/s   | 5.4x    |

## Compression

`compression` measures `CompressionCodec` and `BinaryProtocol` threshold Zstd compression.

| Workload                  | Size change   | Throughput  |
| ------------------------- | ------------- | ----------- |
| 2 KiB JSON with Zstd      | 81.9% smaller | 123k ops/s  |
| 80-entity `WorldSnapshot` | 81.2% smaller | Compressed  |
| Small `MovePacket`        | Skipped (raw) | 9.29M ops/s |

Small packets below the threshold skip compression completely and stay at full throughput.

## Running the benchmarks

The benchmarks live in [netifyjs/benchmarks](https://github.com/netifyjs/benchmarks). Each runs its server in a separate process from the load generator.

| Command                  | What it runs                                                      |
| ------------------------ | ----------------------------------------------------------------- |
| `bun run frameworks`     | Netify against other frameworks over TCP, UDP, WebSocket and HTTP |
| `bun run echo`           | TCP echo: raw Bun, Netify, then Netify framed                     |
| `bun run micro`          | Micro benchmarks for buffers, codecs and the pipeline             |
| `bun run cluster`        | The TCP server on several processes or threads                    |
| `bun run fanout`         | Ticks sent to 1000 clients over TCP and WebSocket                 |
| `bun run mmo`            | The game tick benchmark                                           |
| `bun run mmo:gateway`    | The same game with one world and gateway processes                |
| `bun run reliable`       | Reliable UDP in one process, with and without loss                |
| `bun run reliable:scale` | Many reliable UDP peers spread over load processes                |
| `bun run chaos`          | Bots handing off between shards while shards get killed           |
| `bun run websocket`      | WebSocket echo: bare Bun, native, and the JavaScript codec        |
| `bun run offload`        | `OffloadHandler` with 200 µs of work per message                  |
| `bun run protocol`       | `@netifyjs/protocol` formats against a hand-written binary server |
| `bun run ring`           | `SharedRingBuffer` against `Worker.postMessage` across threads    |
| `bun run compression`    | `CompressionCodec` and `BinaryProtocol` Zstd compression          |

Most take arguments after the script name.

```sh
bun run echo raw,netify,framed 64
bun run micro buffer
bun run cluster framed 4 8 processes
bun run cluster framed 4 8 threads
bun run mmo 5000 4
bun run mmo:gateway 5000 4
bun run reliable:scale 4000 30 4
bun run websocket bun,native,netify 4
bun run offload 4
```

| Benchmark        | Arguments                                                  |
| ---------------- | ---------------------------------------------------------- |
| `echo`           | Variants, then message size in bytes                       |
| `micro`          | A pattern to filter benchmarks by name                     |
| `cluster`        | Variant, workers, load processes, `processes` or `threads` |
| `mmo`            | Players, shards                                            |
| `mmo:gateway`    | Players, gateways, `0` for one process                     |
| `reliable:scale` | Peers, messages a second per peer, load processes          |
| `chaos`          | Shards, players, ms between kills, `0` for none            |
| `websocket`      | Variants, load processes                                   |
| `offload`        | Workers, `0` for inline                                    |

`echo` opens 64 connections with 32 messages in flight each, warms up for a second, then measures for 5. `BENCH_ENCRYPT=1` turns on encryption for `reliable:scale`.

### CPU profiles

Set `BENCH_PROFILE` to a folder and the server runs under Bun's CPU profiler, writing Markdown profiles there.

```sh
BENCH_PROFILE=./profiles bun run echo netify
BENCH_PROFILE=./profiles bun run mmo 5000 1
```

This works with `echo`, `mmo`, `websocket` and `reliable:scale`. Point `BENCH_SERVER` at your own server's script and `echo` starts it in place of the built-in one.

## Hot paths

These habits came out of profiles of code that runs for every message. Netify's own code follows them.

### Flush once per read batch

One read from Bun often carries several messages. Flushes during a read already leave in one write. Flushing once in `channelReadComplete` saves a little bookkeeping on top.

```ts twoslash
import { InboundHandlerAdapter, type HandlerContext } from '@netifyjs/netify'

/**
 * Echoes with one flush per batch
 * @class
 */
class EchoHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Queues the reply
   * @param context the connection
   * @param message what came in
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.write(message)
  }

  /**
   * Sends the batch
   * @param context the connection
   */
  public override channelReadComplete(context: HandlerContext): void {
    context.flush()
  }
}
```

Flushing after every message isn't far behind.

## Forwarding frames unchanged

A proxy in front of game servers passes bytes on untouched. It only needs frame boundaries, to switch a player's backend between messages.

Keep the length field with `initialBytesToStrip: 0` and hand each frame to `channel.send`. Neighbouring frames leave in one write when the read ends, straight from the buffer they arrived in.

```ts twoslash
import {
  InboundHandlerAdapter,
  type ByteBuf,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Passes each frame on as it came in
 * @class
 */
class RelayHandler extends InboundHandlerAdapter<ByteBuf> {
  /**
   * Sends the frame on untouched
   * @param context the connection
   * @param frame one whole frame, length field included
   */
  public override channelRead(context: HandlerContext, frame: ByteBuf): void {
    context.channel.send(frame)
  }
}
```

With `joinFrames: true` on the decoder, your handler gets one buffer per read holding every whole frame. A half-finished frame waits for the next read. The handler above works unchanged.

```ts twoslash
import { LengthFieldBasedFrameDecoder } from '@netifyjs/netify'

const decoder = new LengthFieldBasedFrameDecoder({
  maxFrameLength: 64 * 1024,
  lengthFieldLength: 4,
  joinFrames: true,
})
```

On the framed echo benchmark, against a bare `Bun.listen` server:

| Approach                            | One core  | Four cores |
| ----------------------------------- | --------- | ---------- |
| Copying and re-framing each message | About 80% | 81%        |
| Forwarding frame by frame           | About 88% | 88%        |
| Forwarding with `joinFrames`        | About 98% | 99%        |

The bytes are queued by reference and copied only if they're still waiting when the read ends. They skip your outbound handlers, so don't use this for anything that changes the message. `joinFrames` needs the length field left on.

### Encode straight into the outbound buffer

To encode small messages straight into the channel's outbound buffer and save a copy, give your `MessageToByteEncoder` two methods:

- `measure`, which returns the most bytes a message can take, or -1
- `encodeInto`, which writes the message at an offset and returns how many bytes it used

The encoder uses that path while `context.writesToSocket` is true, meaning no outbound handler sits between it and the socket.

By hand, `channel.reserve(size)` returns an offset into `channel.stagingBuffer`, or -1 if there's no room. On -1, write the normal way. Otherwise fill the bytes in and call `channel.commit()`, or `channel.commit(unused)` if you reserved too much. Only do this from a handler whose `context.writesToSocket` is true.

### Stay synchronous

The core never waits on a promise a handler returns, but an `async` method still creates one on every call. Return `void` where you can. Keep `async` for real I/O and pause reads around it, as [Handlers](/guide/handlers#async-work) shows.

### Read sizes without copying

`buffer.readableBytes` reads a stored number. `buffer.toUint8Array().length` builds a view first.

### Avoid small subarrays

A `subarray` call on Bun takes about 25 to 30 ns, longer than allocating a small `Uint8Array`. `ByteBuf.readSlice` shares memory without calling `subarray`, and `readBytes` copies.

### Fan out once

Encode a broadcast once and send the same bytes to everyone. On TCP that's `ChannelGroup.broadcast`, and on native WebSocket topics it's `server.publish`. `writeAndFlush` in a loop runs the encoder for every player.

### Shard across cores

Your handlers use one core. If sending takes most of it, [`threads`](/scaling/workers#connection-threads) moves the connections to other cores with no other changes. [Clustering](/scaling/clustering) adds processes and [Worker threads](/scaling/workers) covers running your own code on more threads. To split a game world across them, see [Game servers](/scaling/games#sharding-zones-across-cores).

## Next

- [Tuning](/scaling/tuning) to apply these step by step
- [Metrics](/scaling/metrics)
