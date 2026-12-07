---
title: Deploying
description: 'Run a Netify server in production with Bun, Docker or systemd, with TLS, every CPU core, clean restarts, raised OS limits, logs and metrics.'
---

# Deploying

Once players rely on your server, it has to start on boot, and a restart shouldn't drop everyone. Docker or systemd takes care of starting it. Stopping gently is up to your entry file, which should also read its settings from the environment.

## The entry file

There's no build step. Netify ships as TypeScript and Bun runs it directly, so deploying is a matter of copying the project, installing dependencies and starting it.

```sh
bun install --production
bun src/server.ts
```

An entry file that reads the environment and stops cleanly looks like this.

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

`PORT` and `LOG_LEVEL` come from the environment, with defaults for local runs. Bun also loads a `.env` file from the working directory if there is one.

`Cluster.onStop` runs its callback when the process gets `SIGTERM`, or when a cluster worker loses its parent, then exits. It works whether or not the file runs under [`Cluster`](/scaling/clustering), and `Cluster.ready()` does nothing outside one. With both in place the same file runs as a plain process, in a container, under systemd or as a cluster worker. `shutdownGracefully` stops accepting connections, fires a `ShutdownEvent` on every channel and closes whatever's left once the timeout runs out. To warn players before that, add a handler like the one in [Shut down cleanly](/recipes/shutdown).

The server binds `0.0.0.0` unless you pass a `hostname`, which is what you want in a container. Bind `127.0.0.1` when a proxy on the same machine sits in front.

### A single binary

`bun build --compile` bundles a single-process server and Bun itself into one executable, and a Netify server works that way.

```sh
bun build --compile src/server.ts --outfile game-server
PORT=7000 ./game-server
```

It doesn't suit `Cluster`. The machine needs Bun on the `PATH` and your source files on disk, because the cluster starts each worker by running `bun` with the path to a script. Deploy the source when you cluster.

## Docker

The official `oven/bun` image has Bun installed and a `bun` user to run as.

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

Pin a full version tag once you know which Bun version you test on. For a UDP or reliable UDP server, expose the port with `/udp` on the end, like `EXPOSE 9000/udp`, and publish it the same way with `-p 9000:9000/udp`.

`docker stop` sends `SIGTERM` to the process and kills it 10 seconds later if it's still running. That's tight next to an 8 second graceful shutdown. Give it more room with `docker stop -t 20` or `stop_grace_period` in Compose. Bun runs as process 1 in the container, and process 1 ignores signals it has no handler for. The `Cluster.onStop` call above installs one. Without it, `docker stop` always waits out the full timeout.

## systemd

On a plain Linux server, a systemd unit starts the server on boot and restarts it if it crashes.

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

Then turn it on with `sudo systemctl enable --now game`, and read its output with `journalctl -u game -f`.

These lines matter most:

- `ExecStart` needs the full path to Bun. The installer puts it in `~/.bun/bin` by default. Either copy it to `/usr/local/bin` or point at where it is. When you run a cluster, `bun` must also be on the service's `PATH`, since that's how the workers start.
- `KillMode=mixed` sends `SIGTERM` to the main process only. With a cluster that's the parent, which then stops each worker in turn. The default mode signals every process in the service at once.
- `TimeoutStopSec` is how long systemd waits before it kills what's left. Keep it above your graceful shutdown timeout.
- `ExecReload` sends `SIGHUP`, which `systemctl reload game` uses. Wire that to `cluster.reload()` as [Deploying new code](/scaling/clustering#deploying-new-code) shows and a reload swaps workers without closing the port.
- `LimitNOFILE` raises the open file limit. Every connection is a file descriptor, and the usual default of 1024 runs out fast.

## TLS

You can encrypt traffic in Netify itself or at a proxy in front of it.

In Netify, pass Bun's TLS settings to `options` on `ServerBootstrap` or `WebSocketBootstrap` and your pipeline stays the same (there's a full example under [TLS](/transports/tcp#tls)). You keep one process with nothing in between, and the server sees each player's real address.

At a proxy, the proxy holds the certificate and talks plain TCP to Netify on a private address. That's useful when you already renew certificates in one place, or run several servers behind one address. The proxy has to pass raw TCP, though, because your protocol isn't HTTP.

- nginx does it with its `stream` module. Most distribution packages include it, or ship it as a module you load.
- HAProxy does it in `mode tcp`.
- Caddy needs the third-party `layer4` plugin. The standard build only proxies HTTP.

An nginx `stream` block goes at the top level of `nginx.conf`, beside the `http` block.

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

WebSocket is different, because it starts as an HTTP request. Any HTTP reverse proxy that handles WebSocket upgrades can sit in front of `WebSocketBootstrap`, and browsers on an `https` page need one or Netify's own TLS, since they only allow `wss://` there. Caddy passes upgrades without extra settings. nginx needs the `Upgrade` and `Connection` headers forwarded in the `location` that proxies it.

::: warning Client addresses behind a proxy
With a proxy in front, every connection comes from the proxy's address. `channel.remoteAddress` shows the proxy, and `maxConnectionsPerAddress` counts every player as one client and soon turns them all away. Netify doesn't read the PROXY protocol header, so turn that limit off and set per-client limits on the proxy instead. On WebSocket, the `upgrade` hook gets the HTTP request and can read a forwarded address header your proxy sets.
:::

## Using every core

One Bun process runs your JavaScript on one core. [Clustering](/scaling/clustering) runs the server file once per core, with every process sharing the port through `reusePort`, which the entry file above already sets. Point Docker's `CMD` or systemd's `ExecStart` at the cluster file in place of the server file and nothing else changes.

Each process has its own players and its own limits, `maxConnections` included. UDP can't share a port between processes. The usual layout for UDP is in [UDP on several cores](/scaling/clustering#udp-on-several-cores).

## Restarts and deploys

A restart drops every connection on the process that stops. How to stop it gently is covered on other pages:

- [Stopping without dropping players](/scaling/clustering#stopping-without-dropping-players) explains the stop order and timeouts.
- [Deploying new code](/scaling/clustering#deploying-new-code) swaps cluster workers one at a time with `reload`.
- [Shut down cleanly](/recipes/shutdown) tells players the server is going before it closes their connections.

Make the timeouts nest. Your graceful shutdown timeout goes inside the cluster's `stopTimeout`, which goes inside `docker stop -t` or `TimeoutStopSec`. An outer wait that's shorter cuts the inner ones off.

## OS limits

Linux defaults are sized for a desktop, and a busy server can outgrow them.

| Limit                                    | Why it matters                                                                                  | Where to set it                                       |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Open files                               | Each connection uses one, and the usual default is 1024                                         | `LimitNOFILE` in systemd, `--ulimit nofile` in Docker |
| `net.core.somaxconn`                     | Caps connections waiting to be accepted, which fill up after a restart when everyone reconnects | `sysctl`, 4096 by default on recent kernels           |
| `net.core.rmem_max`, `net.core.wmem_max` | Cap the UDP socket buffers you ask for                                                          | `sysctl`                                              |

Running out of open files shows up as new connections failing while the server otherwise looks fine. `ulimit -n` in the shell that starts the server tells you the current limit, and under systemd only `LimitNOFILE` counts.

The UDP buffers matter because a server socket shares one kernel buffer between every client, and the kernel drops packets that don't fit. Netify logs `Socket buffer is smaller than asked` when the kernel grants less. Asking for a bigger buffer and spotting the drops are covered under [Before you ship](/transports/udp#before-you-ship).

The limits Netify itself enforces, like frame sizes and queued bytes, are in [Safety limits](/scaling/safety). Set those before you open the port.

## Logs

Netify logs through a `Logger`, which is any object with `debug(fields, message)` and `warn(fields, message)`. `ConsoleLogger` is the default and prints to the console, which systemd's journal and Docker both collect. Its `level` is `'info'` by default, which shows warnings and hides debug lines. Set `'debug'` while you chase a problem and `'warn'` or `'silent'` to quiet it down.

Pass your logger to `childOptions`, as the entry file does, and every channel logs through it. A pino instance fits the `Logger` type if you want JSON logs for a log collector.

What turns up in the log is mostly errors nobody handled (`Error was not handled`) and connections the client reset (`Connection was reset`, at debug level). [Troubleshooting](/help/troubleshooting) explains the common ones.

## Metrics

`MetricsHandler` counts connections, bytes, messages and handler time across every channel it's in. Read a snapshot on a timer and send it wherever your dashboards live. The setup, and what each number means, is in [Metrics](/scaling/metrics). In a cluster each process keeps its own counters.

## Next

- [Safety limits](/scaling/safety) to set before you go public.
- [Troubleshooting](/help/troubleshooting) for errors you might see once players arrive.
- [Clustering](/scaling/clustering) for more on running across cores.
