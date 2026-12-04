---
title: Photon on Netify
description: 'Run Photon Realtime clients against a Netify server. Name, Master and Game servers over UDP, TCP and WebSocket, with lobbies, custom authentication, WebRPC and webhooks.'
---

# Photon

`@netifyjs/protocol/photon` speaks the Photon wire protocol and runs the three servers a self-hosted Photon deployment is made of: the Name Server, the Master Server and the Game Servers. Clients built on Photon Realtime or PUN connect to it the way they connect to Photon Server.

Photon keeps the game logic in the client. The server does logins, lobbies, matchmaking, rooms, room and player properties, events and the event cache, and all of that is here. What you write is configuration, plus login checks and WebRPC if your game uses them.

## What maps to what

| Photon Server                          | Netify                                           |
| -------------------------------------- | ------------------------------------------------ |
| `PhotonServer.config` and its apps     | The object you give `PhotonServer.of`            |
| NameServer, Master and GameServer apps | `roles`, all three by default                    |
| `Nodes.txt` on the Name Server         | `name.nodes`                                     |
| UDP, TCP and WebSocket listeners       | `ports` on `name`, `master` and each game server |
| `AuthSettings` and its providers       | `authentication`                                 |
| A custom authentication web service    | `HttpAuthenticationProvider`, or your own class  |
| `WebRpcSettings`                       | `rpc` on `master` and each game server           |
| The token secrets                      | `token`                                          |

## A server

```ts twoslash
import { PhotonServer } from '@netifyjs/protocol/photon'

const server = await PhotonServer.of({
  token: {
    tokenKey: Bun.env['TOKEN_KEY'] ?? '',
    hmacKey: Bun.env['HMAC_KEY'] ?? '',
  },
  address: '203.0.113.7',
}).bind()

process.on('SIGINT', (): void => {
  void server.shutdown(5000)
})
```

That's a whole deployment in one process. A client logs in at the Name Server, gets sent to the Master for lobbies and matchmaking, then to a Game Server for the room. `address` is what clients are told to connect to at each step, and it has to be reachable from where they are. It's `127.0.0.1` if you leave it out.

The token keys seal the token a client carries from one server to the next. Every process of a deployment needs the same two.

## Ports

Each server listens on the ports Photon ships with.

| Server | UDP  | TCP  | WebSocket | Secure WebSocket |
| ------ | ---- | ---- | --------- | ---------------- |
| Name   | 5058 | 4533 | 9093      | 19093            |
| Master | 5055 | 4530 | 9090      | 19090            |
| Game   | 5056 | 4531 | 9091      | 19091            |

Change one with `ports`, or set it to `null` to leave that listener out. `server.ports` has what was bound.

```ts twoslash
import { PhotonServer, type TokenSettings } from '@netifyjs/protocol/photon'

declare const token: TokenSettings
// ---cut---
PhotonServer.of({
  token,
  name: { ports: { tcp: null, webSocket: 8093 } },
})
```

The secure WebSocket listeners open once you give `tls` a key and certificate as PEM. WebSocket clients also need `hostname`, since browsers connect by name.

## Options

`token` is the only one you have to give.

| Option           | Default      | What it does                                 |
| ---------------- | ------------ | -------------------------------------------- |
| `token`          |              | Keys the servers seal tokens with            |
| `roles`          | All three    | Servers this process runs                    |
| `bind`           | Every one    | Interface the listeners bind                 |
| `address`        | `127.0.0.1`  | Public IPv4 address clients are sent to      |
| `addressV6`      | None         | Public IPv6 address clients are sent to      |
| `hostname`       | None         | Public host name                             |
| `applications`   | Any          | App ids and versions that are let in         |
| `authentication` | Off          | Custom authentication                        |
| `tls`            | None         | Key and certificate for secure WebSocket     |
| `name`           | Stock        | Region, cluster and ports of the Name Server |
| `master`         | Stock        | Lobbies, limits and ports of the Master      |
| `games`          | One, stock   | The Game Servers                             |
| `udp`            | Photon's own | Timing and limits of reliable UDP            |
| `scaling`        | One process  | [Several workers](#across-cores)             |
| `logger`         | None         | Hears about sessions and messages that fail  |

`udp.sendDelay` and `udp.ackDelay` are how long queued messages and acks wait for more to go out with them. Both are 5 ms, as on Photon's own server. Set them to `0` and replies leave at the end of the event loop turn that produced them, which cuts the wait on a request that has nothing else in flight.

Each UDP listener asks the system for a 4 MiB receive buffer, set with `udp.receiveBufferSize`. Every client's acks and requests land on that one socket, and the default of about 200 KB overflows once a few hundred clients are busy. The kernel then drops datagrams and clients wait on resends. Linux caps the size at `net.core.rmem_max`, which is about 200 KB on many distributions, and the server logs `Socket buffer is smaller than asked` if it got less. Raise it on the host:

```sh
sysctl -w net.core.rmem_max=4194304
```

A Game Server encodes a room event once and writes the same bytes to every TCP client that reads them. `sharedFrames: false` in a game's settings turns that off.

The Name Server answers for region `eu` unless `name.region` says otherwise. To accept only your own game, list it:

```ts twoslash
import { PhotonServer, type TokenSettings } from '@netifyjs/protocol/photon'

declare const token: TokenSettings
// ---cut---
PhotonServer.of({
  token,
  applications: {
    any: false,
    known: [{ id: 'my-game', versions: ['1.0', '1.1'] }],
  },
})
```

## Logins

With `authentication` off, every client gets in under the user id it asked for. Turn it on and each login goes to the provider for the type the client picked.

```ts twoslash
import { type TokenSettings } from '@netifyjs/protocol/photon'

declare const token: TokenSettings
// ---cut---
import {
  type AuthenticationAttempt,
  type AuthenticationProvider,
  AuthenticationResult,
  CustomAuthenticationType,
  HttpAuthenticationProvider,
  PhotonServer,
} from '@netifyjs/protocol/photon'

/**
 * Lets in players with the right password
 * @class
 */
class PasswordProvider implements AuthenticationProvider {
  /**
   * Checks one login
   * @param attempt what the client sent
   */
  public authenticate(
    attempt: AuthenticationAttempt,
  ): Promise<AuthenticationResult> {
    const password = new URLSearchParams(attempt.parameters ?? '').get(
      'password',
    )

    return Promise.resolve(
      password === 'secret'
        ? AuthenticationResult.ok({ userId: attempt.userId })
        : AuthenticationResult.failed('Password is wrong'),
    )
  }
}

await PhotonServer.of({
  token,
  authentication: {
    enabled: true,
    providers: {
      [CustomAuthenticationType.CUSTOM]: new PasswordProvider(),
      [CustomAuthenticationType.STEAM]: new HttpAuthenticationProvider({
        url: 'https://auth.example.com/steam',
      }),
    },
  },
}).bind()
```

`attempt.parameters` is the query string from the client's `AuthenticationValues` and `attempt.data` is its body. `AuthenticationResult.ok` takes the user id, a nickname, `data` to show the client and a `cookie` that stays in the token for the servers. `AuthenticationResult.data` asks the client for another round.

`HttpAuthenticationProvider` calls a web service the way Photon does. A service you already run for Photon Server works with the same URL.

Clients that send no auth values are turned away unless `allowAnonymous` is true.

## WebRPC

`rpc` takes a `WebRpcService`. `HttpWebRpcService` forwards each call to a web service, with the same request and response shape Photon uses. Clients can call it from the Master and from inside a room, and each takes its own.

```ts twoslash
import { type TokenSettings } from '@netifyjs/protocol/photon'

declare const token: TokenSettings
// ---cut---
import { HttpWebRpcService, PhotonServer } from '@netifyjs/protocol/photon'

const rpc = new HttpWebRpcService({ baseUrl: 'https://api.example.com/rpc' })

await PhotonServer.of({
  token,
  master: { rpc },
  games: [{ rpc }],
}).bind()
```

To answer calls in process, write a class with one method, `call(call)`, that returns a `WebRpcResult`. The call has the path, the parameters, the user id and the cookie your provider left in the token.

## Webhooks

`hooks` on a game server posts room events to your web service, the way Photon's WebHooks 1.2 plugin does. A service written for that plugin works with the same paths.

```ts twoslash
import { PhotonServer, type TokenSettings } from '@netifyjs/protocol/photon'

declare const token: TokenSettings
// ---cut---
await PhotonServer.of({
  token,
  games: [
    {
      hooks: {
        baseUrl: 'https://api.example.com/photon',
        pathCreate: 'create',
        pathJoin: 'join',
        pathLeave: 'leave',
        pathEvent: 'event',
        pathGameProperties: 'properties',
        pathClose: 'close',
        isPersistent: true,
      },
    },
  ],
}).bind()
```

| Option               | What it does                                            |
| -------------------- | ------------------------------------------------------- |
| `baseUrl`            | Address every path is added to                          |
| `pathCreate`         | Told about new rooms                                    |
| `pathLoad`           | Where saved rooms come from, the create path by default |
| `pathJoin`           | Told about joins                                        |
| `pathLeave`          | Told about players who leave, with the reason           |
| `pathEvent`          | Gets events raised with the `HttpForward` flag          |
| `pathGameProperties` | Gets property changes raised with the flag              |
| `pathClose`          | Told about rooms that close, with their state if saved  |
| `isPersistent`       | Saves rooms that still have inactive players            |
| `hasErrorInfo`       | Tells clients about hooks that failed                   |
| `asyncJoin`          | Lets a plain join load a saved room                     |
| `customHttpHeaders`  | Headers added to every request                          |

With `isPersistent`, a room that closes with inactive players is posted to `pathClose` with its state. The next create or rejoin under that name asks `pathLoad` for it. The state is in the plugin's format, and states your service already holds will load.

A room with no `hooks` doesn't run any of this code. Under a cluster, each hook is posted once by the worker that owns the room.

## SQL lobbies

SQL lobby filters run in SQLite, as they do on Photon Server. A filter runs on a read-only connection and only its first statement is compiled.

A client can still send a query that takes a very long time. `master.limitSqlFilterTime` is a budget in milliseconds for one filter. With it set, each SQL lobby runs its filters in a process of its own, and a filter that overruns is cut off with an `interrupted` error. That costs about 25 µs a filter against under 1 µs without, and it's off by default.

## One server per process

`PhotonServer.role(config, role)` runs one of the three with the same config. Give every process the same `token`, and each Game Server the address it's reached on.

```ts twoslash
import { type PhotonConfig, PhotonServer } from '@netifyjs/protocol/photon'

declare const config: PhotonConfig
// ---cut---
await PhotonServer.role(config, 'game').bind()
```

`games` takes several entries if one process should run more than one Game Server.

## Across cores

Under a [`Cluster`](/scaling/clustering), open a `ShardLink` in the worker and pass it as `scaling.link`.

```ts twoslash
import { type TokenSettings } from '@netifyjs/protocol/photon'

declare const token: TokenSettings
// ---cut---
import { Cluster, Gateway, ShardLink } from '@netifyjs/netify'
import { PhotonServer } from '@netifyjs/protocol/photon'

const link = await ShardLink.open()
const gateway = new Gateway(link)

const server = await PhotonServer.of({
  token,
  scaling: { link, layout: 'shared', gateway },
}).bind()

Cluster.onStop(async (): Promise<void> => {
  await server.shutdown(5000)
  gateway.close()
  await link.close()
})

Cluster.ready()
```

Every worker runs all three servers. An application's lobbies live on one worker and each room lives on one worker. A client can connect to any of them, and its session moves to the worker that owns what it asked for. [Across cores](/protocols/scaling#what-happens-to-a-session) has how that works.

| `scaling` option | What it does                                            |
| ---------------- | ------------------------------------------------------- |
| `link`           | Connects the workers                                    |
| `layout`         | `'shared'` ports, or `'apart'` for a set per worker     |
| `gateway`        | Publishes room events once for every worker             |
| `applications`   | Picks the worker of each application, a hash by default |
| `rooms`          | Picks the worker of each room behind shared ports       |
| `topic`          | Goes in front of the link topics Photon uses            |

With `'shared'`, the TCP and WebSocket ports are the same on every worker and the kernel picks one. With `'apart'`, each worker's ports sit four above the last worker's, and the Master sends a client straight to the Game Server that has its room.

Bun can't share a UDP port between processes. In both layouts each worker's UDP ports sit four above the last worker's, and clients are told the right one. With the stock ports, shard 2's Master listens on UDP 5063.

Give `ShardLink.open` its [`peers` and a `secret`](/scaling/sharding#across-machines) to spread the workers over machines.

## A client

`PhotonClient` is a Photon client for bots, load tests and your own test suite. It follows the same hops a real one does.

```ts twoslash
import { PhotonClient, PhotonValue } from '@netifyjs/protocol/photon'

const client = await PhotonClient.of({
  hostname: '127.0.0.1',
  port: 5058,
  transport: 'udp',
  application: 'my-game',
  version: '1.0',
}).connect()

await client.joinLobby()
await client.createRoom('arena')
client.raise(1, PhotonValue.string('hello'))

await client.disconnect()
```

`transport` is `'udp'`, `'tcp'`, `'webSocket'` or `'secureWebSocket'`, and `port` is the Name Server's port for it. `client.next(type)` waits for the next packet of a class, which is how a test reads an event.

## Tested clients

The official JavaScript SDK 4.4.0 has been run against it over WebSocket and secure WebSocket. The C# Realtime library 4.1.8 has been run over UDP, TCP, WebSocket and secure WebSocket, with both binary protocol versions, `AuthOnce` logins and encrypted payloads. Older C# libraries, 4.1.1 and 4.0.5, connect over UDP and TCP.

Between them they cover regions, custom authentication, lobbies and room lists, random joins with an SQL filter, cached events, interest groups, property changes, master client switches, rejoining and WebRPC. A JavaScript host and a C# guest can share a room.

Datagram encryption works in mode 10. The server turns mode 13 away.

## Stopping

`await server.shutdown(5000)` closes the listeners and gives open sessions that long to finish. Close the gateway and the link after it.
