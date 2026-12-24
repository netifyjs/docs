---
title: Deploying
description: 'Run a Netify server in production with Docker or systemd, TLS, every core, clean restarts, OS limits, logs and metrics.'
---

# Deploying

## The entry file

There's no build step. Copy the project, install and start it.

```sh
bun install --production
bun src/server.ts
```

This one reads the environment and stops cleanly.

::: code-group

```ts twoslash [src/server.ts]
import {
  Cluster,
  ConsoleLogger,
  InboundHandlerAdapter,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
  type LogLevel,
} from '@netifyjs/netify'

const levels: readonly LogLevel[] = ['debug', 'info', 'warn', 'silent']
const wanted = Bun.env['LOG_LEVEL']
const level = levels.find((known: LogLevel): boolean => known === wanted)

const logger = new ConsoleLogger({ level: level ?? 'info' })
const port = Number(Bun.env['PORT'] ?? '7000')

/**
 * Sends back whatever it gets
 * @class
 */
class EchoHandler extends InboundHandlerAdapter<unknown> {
  public override channelRead(context: HandlerContext, message: unknown): void {
    context.writeAndFlush(message)
  }

  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    logger.warn({ err: error, channel: context.channel.id }, 'Channel failed')
    void context.close()
  }
}

const server = await new ServerBootstrap()
  .options({ reusePort: true, maxConnectionsPerAddress: 16 })
  .childOptions({ logger })
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<EchoHandler>('echo', new EchoHandler())
  })
  .bind({ port })

Cluster.ready()
Cluster.onStop((): Promise<void> => server.shutdownGracefully(8000))
```

:::

Bun also loads a `.env` file from the working directory.

`Cluster.onStop` runs on `SIGTERM`, or when a cluster worker loses its parent, then exits. `Cluster.ready()` does nothing outside [`Cluster`](/scaling/clustering), so the same file runs anywhere. `shutdownGracefully` stops accepting, fires a `ShutdownEvent` on every channel and closes the rest at the timeout. To warn players first, see [Shut down cleanly](/recipes/shutdown).

The server binds `0.0.0.0` unless you pass a `hostname`. Bind `127.0.0.1` behind a proxy on the same machine.

### A single binary

`bun build --compile` bundles a single-process server and Bun into one executable.

```sh
bun build --compile src/server.ts --outfile game-server
PORT=7000 ./game-server
```

On Bun 1.5, `bun compile` turns your code into machine code when you build.

```sh
bun compile src/server.ts --outfile game-server
```

This is a small game server with 150 players, sending packets and entities:

|             | `bun`  | `bun compile` |
| ----------- | ------ | ------------- |
| Start       | 74 ms  | 8 ms          |
| Memory      | 84 MB  | 46 MB         |
| CPU at load | 1.28 s | 1.47 s        |

It suits lots of small servers on one machine. A busy server does better on plain `bun`.

Neither works with `Cluster`, which starts workers by running `bun` on a script. Deploy the source when you cluster.

## Docker

The `oven/bun` image has a `bun` user to run as.

::: code-group

```dockerfile [Dockerfile]
FROM oven/bun:1
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY src ./src

USER bun
ENV PORT=7000
EXPOSE 7000
CMD ["bun", "src/server.ts"]
```

:::

Pin a full version tag once you know which Bun you test on. For UDP or reliable UDP, use `EXPOSE 9000/udp` and `-p 9000:9000/udp`.

`docker stop` sends `SIGTERM` and kills the process 10 seconds later. That's tight for an 8 second shutdown, so use `docker stop -t 20` or `stop_grace_period` in Compose. Bun runs as process 1, which ignores signals without a handler. `Cluster.onStop` installs one. Without it, `docker stop` always waits the full timeout.

## systemd

A unit starts the server on boot and restarts it on a crash.

::: code-group

```ini [/etc/systemd/system/game.service]
[Unit]
Description=Game server
After=network-online.target
Wants=network-online.target

[Service]
User=game
WorkingDirectory=/srv/game
ExecStart=/usr/local/bin/bun src/server.ts
ExecReload=/bin/kill -HUP $MAINPID
Environment=PORT=7000
Environment=LOG_LEVEL=info
Restart=on-failure
KillMode=mixed
TimeoutStopSec=20
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

:::

Turn it on with `sudo systemctl enable --now game` and follow it with `journalctl -u game -f`.

| Line             | Why                                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `ExecStart`      | Needs the full path to Bun, which installs to `~/.bun/bin`. A cluster also needs `bun` on the service's `PATH`                              |
| `KillMode=mixed` | Sends `SIGTERM` to the main process only. A cluster parent then stops each worker in turn. The default signals every process at once        |
| `TimeoutStopSec` | How long systemd waits before killing what's left. Keep it above your shutdown timeout                                                      |
| `ExecReload`     | Sends `SIGHUP` on `systemctl reload game`. Wire it to `cluster.reload()` as in [Deploying new code](/scaling/clustering#deploying-new-code) |
| `LimitNOFILE`    | Each connection is a file descriptor, and the usual default of 1024 runs out fast                                                           |

## TLS

In Netify, pass Bun's TLS settings to `options` on `ServerBootstrap` or `WebSocketBootstrap` (see [TLS](/transports/tcp#tls)). The pipeline stays the same and the server sees real player addresses.

At a proxy, the proxy holds the certificate and talks plain TCP to Netify. It has to pass raw TCP:

- nginx with its `stream` module.
- HAProxy in `mode tcp`.
- Caddy with the third-party `layer4` plugin.

The nginx `stream` block goes at the top level of `nginx.conf`, beside `http`.

```nginx
stream {
    upstream game {
        server 127.0.0.1:7000;
    }

    server {
        listen 7443 ssl;
        ssl_certificate     /etc/ssl/game/fullchain.pem;
        ssl_certificate_key /etc/ssl/game/privkey.pem;
        proxy_pass game;
    }
}
```

For `WebSocketBootstrap`, any HTTP proxy that handles upgrades works. Browsers on an `https` page only allow `wss://`, so they need a proxy or Netify's TLS. Caddy passes upgrades as is. nginx needs the `Upgrade` and `Connection` headers forwarded in the `location`.

::: warning Client addresses behind a proxy
Every connection comes from the proxy's address, and `maxConnectionsPerAddress` soon turns everyone away. Netify doesn't read the PROXY protocol header. Turn that limit off and limit on the proxy. On WebSocket, the `upgrade` hook can read a forwarded address header.
:::

## Using every core

[Clustering](/scaling/clustering) runs the server file once per core, sharing the port through `reusePort`. Point `CMD` or `ExecStart` at the cluster file instead.

Each process has its own limits, `maxConnections` included. UDP can't share a port. See [UDP on several cores](/scaling/clustering#udp-on-several-cores).

## Restarts and deploys

A restart drops every connection on the process that stops. With `@netifyjs/protocol`, [`suspend()`](/protocols/resume#restart-without-kicking-anyone) hands each player's session to the next one.

- [Stopping without dropping players](/scaling/clustering#stopping-without-dropping-players) has the stop order and timeouts.
- [Deploying new code](/scaling/clustering#deploying-new-code) swaps workers one at a time.
- [Shut down cleanly](/recipes/shutdown) warns players first.

Nest the timeouts. Graceful shutdown goes inside the cluster's `stopTimeout`, which goes inside `docker stop -t` or `TimeoutStopSec`.

## OS limits

| Limit                                    | Why it matters                                                     | Where to set it                                       |
| ---------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------- |
| Open files                               | One per connection, usually 1024 by default                        | `LimitNOFILE` in systemd, `--ulimit nofile` in Docker |
| `net.core.somaxconn`                     | Caps connections waiting to be accepted, which fill after restarts | `sysctl`, 4096 by default on recent kernels           |
| `net.core.rmem_max`, `net.core.wmem_max` | Cap the UDP socket buffers you ask for                             | `sysctl`                                              |

Running out of open files makes new connections fail. `ulimit -n` shows the limit, but under systemd only `LimitNOFILE` counts.

A UDP server socket shares one kernel buffer between every client, and packets that don't fit are dropped. Netify logs `Socket buffer is smaller than asked` when the kernel grants less. See [Before you ship](/transports/udp#before-you-ship).

Netify's own limits are in [Safety limits](/scaling/safety).

## Logs

A `Logger` is any object with `debug(fields, message)` and `warn(fields, message)`. The default `ConsoleLogger` prints to the console, which the journal and Docker collect. Its `level` defaults to `'info'`, which shows warnings and hides debug lines. The others are `'debug'`, `'warn'` and `'silent'`.

Pass the logger to `childOptions` and every channel uses it. A pino instance fits the `Logger` type for JSON logs.

Expect mostly `Error was not handled` and, at debug level, `Connection was reset`. See [Troubleshooting](/help/troubleshooting).

## Metrics

`MetricsHandler` counts connections, bytes, messages and handler time. Read a snapshot on a timer. See [Metrics](/scaling/metrics). Each cluster process keeps its own counters.

For Kubernetes liveness and readiness probes alongside a `/metrics` route, run [`ProbeServer`](/scaling/metrics#health-and-metrics-server) on an internal port.

## Next

- [Safety limits](/scaling/safety)
- [Troubleshooting](/help/troubleshooting)
- [Clustering](/scaling/clustering)
