---
title: Metrics
description: 'Count connections, bytes, messages and handler time on a Netify server with MetricsHandler, and read rates to decide when to add shards.'
---

# Metrics

`MetricsHandler` counts connections, bytes and messages for every channel it sits in, and can time your handlers. Put one shared instance at the front of each pipeline and read it with `snapshot`.

```ts twoslash
import { MetricsHandler, ServerBootstrap, type Channel } from '@netifyjs/netify'

const metrics = new MetricsHandler({ timing: true })

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline.addFirst<MetricsHandler>('metrics', metrics)
  })
  .bind({ port: 7000 })

setInterval((): void => {
  const now = metrics.snapshot()
  console.log(
    `${String(now.connections)} players`,
    `${(now.readRate / 1024).toFixed(0)} KiB/s in`,
    `${(now.writeRate / 1024).toFixed(0)} KiB/s out`,
    `${now.averageTime.toFixed(1)} µs per message`,
  )
}, 10_000)
```

## What it counts

| Field                       | What it is                                              |
| --------------------------- | ------------------------------------------------------- |
| `connections`               | Channels open now                                       |
| `opened`, `closed`          | Channels opened and closed since the start              |
| `bytesRead`, `bytesWritten` | Bytes from and to the socket since the start            |
| `messagesRead`              | Messages that reached the handler since the start       |
| `pendingBytes`              | Bytes queued for open sockets now                       |
| `readRate`, `writeRate`     | Bytes a second since the last snapshot                  |
| `messageRate`               | Messages a second since the last snapshot               |
| `averageTime`               | Microseconds per message in the handlers after this one |
| `slowestTime`               | The slowest message since the last snapshot, in µs      |
| `latencyP50Ms`              | Median message latency since the last snapshot, in ms   |
| `latencyP95Ms`              | 95th percentile latency since the last snapshot, in ms  |
| `latencyP99Ms`              | 99th percentile latency since the last snapshot, in ms  |

Byte counts include writes that skip the pipeline, like `channel.send`, `ChannelGroup.broadcast` and native WebSocket topics. The rates, `averageTime`, `slowestTime` and latency percentiles cover the time since the previous `snapshot`, so read on a steady timer. Each channel also has its own `bytesRead`, `bytesWritten` and `pendingBytes`.

## Timing handlers

`timing: true` measures the synchronous part of the rest of the pipeline for each message, keeping a 1024-entry circular sample ring for `latencyP50Ms`, `latencyP95Ms` and `latencyP99Ms`. It costs two clock reads per message and is off by default.

- A rising `averageTime` or `latencyP99Ms` means your handlers are the bottleneck. [Worker threads](/scaling/workers) or more [shards](/scaling/sharding) help.
- A rising `pendingBytes` with a low `averageTime` means slow clients or a saturated network.

## Prometheus

Call `metrics.prometheus({ prefix, labels })` to render every counter and gauge in Prometheus text exposition format. When `timing: true` is enabled, it includes `latency_p50_ms`, `latency_p95_ms` and `latency_p99_ms`.

```ts twoslash
import { MetricsHandler } from '@netifyjs/netify'

const metrics = new MetricsHandler({ timing: true })

Bun.serve({
  port: 9090,
  fetch: (): Response =>
    new Response(
      metrics.prometheus({
        prefix: 'game',
        labels: { shard: '0', region: 'eu' },
      }),
      {
        headers: {
          'content-type': 'text/plain; version=0.0.4; charset=utf-8',
        },
      },
    ),
})
```

`prefix` defaults to `'netify'`. See [`PrometheusOptions`](/reference/options#prometheusoptions).

## Health and metrics server

`ProbeServer` runs an internal HTTP server serving liveness, readiness and Prometheus metrics on one port. It binds `127.0.0.1` by default and accepts `GET` and `HEAD` requests.

```ts twoslash
import {
  Bootstrap,
  ChannelPool,
  EventLoopMonitor,
  MetricsHandler,
  ProbeServer,
  ServerBootstrap,
  Shutdown,
  type Channel,
} from '@netifyjs/netify'

const metrics = new MetricsHandler({ timing: true })
const monitor = EventLoopMonitor.start({ maxLagMs: 50 })
const databasePool = ChannelPool.of({
  bootstrap: new Bootstrap(),
  address: { hostname: '127.0.0.1', port: 5432 },
  max: 16,
})

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline.addFirst<MetricsHandler>('metrics', metrics)
  })
  .bind({ port: 7000 })

const probes = await ProbeServer.start({
  hostname: '0.0.0.0',
  port: 9090,
  servers: [server],
  monitors: [monitor],
  pools: [databasePool],
  metrics,
  prometheus: { prefix: 'game', labels: { region: 'eu' } },
  checks: {
    database: async (): Promise<boolean> => databasePool.stats.total > 0,
  },
  checkTimeout: 1500,
})

Shutdown.watch([server, databasePool, probes], { timeout: 8000 })
```

| Route      | Default path | What it serves                                                                                                                   |
| ---------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Liveness   | `/livez`     | Always returns `200` with `{"status":"ok"}` while the event loop responds                                                        |
| Readiness  | `/readyz`    | Evaluates `servers`, `monitors`, `links` and custom `checks` in parallel, returning `200` if all pass or `503` otherwise         |
| Prometheus | `/metrics`   | Combines `metrics`, event-loop lag and overload gauges from `monitors` and `total`/`idle`/`leased`/`waiting` gauges from `pools` |

- `servers` checks that every `ServerChannel` is open and not draining. Once `drain` starts during shutdown, `/readyz` flips to `503` straight away so load balancers stop sending new connections.
- `monitors` checks that no `EventLoopMonitor` is overloaded.
- `links` checks that every `ShardLink` is open.
- `checks` runs sync or async predicates bounded by `checkTimeout` (`2000` ms by default). A check that throws or exceeds its timeout reports `false`.
- `/metrics` returns `404` if none of `metrics`, `monitors` or `pools` are passed.

`ProbeServer` exposes `close()`, so pass it to `Shutdown.watch` alongside your server and pools.

## In a cluster

Every worker keeps its own counters. Send each worker's snapshot somewhere on a timer, like shard 0 over [`ShardLink`](/scaling/sharding) or your monitoring system.

## Next

- [Inspector](/production/inspector) to look at one connection or packet
- [Tuning](/scaling/tuning) once you know where the time goes
- [Troubleshooting](/help/troubleshooting)
