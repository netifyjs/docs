---
title: Metrics
description: 'Count connections, bytes, messages and handler time on a Netify server with MetricsHandler, and read rates to decide when to add shards.'
---

# Metrics

Before you add cores or shards, it helps to know where a server is busy. `MetricsHandler` counts connections, bytes and messages for every channel it sits in, and can time your handlers too. Put one shared instance at the front of each pipeline and read the numbers with `snapshot`.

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

The byte counts come from the channel itself and include writes that skip the pipeline, like `channel.send`, `ChannelGroup.broadcast` and native WebSocket topics. The rates, `averageTime` and `slowestTime` cover the time since the previous `snapshot`, so read them on a steady timer like the one above. Each channel also has its own `bytesRead`, `bytesWritten` and `pendingBytes` if you want numbers for one player.

## Timing handlers

With `timing: true`, the handler measures how long the rest of the pipeline takes for each message. It only counts the synchronous part, not async work a handler starts. That costs two clock reads per message, and it's off by default.

The numbers tell you where to look:

- If `averageTime` keeps rising, your handlers are the bottleneck, and [worker threads](/scaling/workers) or more [shards](/scaling/sharding) will help.
- If `pendingBytes` rises while `averageTime` stays low, the problem is slow clients or a saturated network.

## In a cluster

Every worker keeps its own counters. To see the whole server, send each worker's snapshot to one place on a timer, like shard 0 over [`ShardLink`](/scaling/sharding), or straight to your monitoring system.

## Next

- [Tuning](/scaling/tuning) once you know where the time goes
- [Troubleshooting](/help/troubleshooting)
