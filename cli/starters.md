---
title: Starters
description: 'The servers and clients bun create @netifyjs can write, with their ports and settings.'
---

# Starters

Pick one when `bun create @netifyjs` asks, or pass `--kind` and `--template`.

## Servers

| Name           | What it builds                      | Port                 |
| -------------- | ----------------------------------- | -------------------- |
| `tcp`          | Line based chat room                | 9000                 |
| `websocket`    | Chat room for browsers              | 8080, path `/chat`   |
| `udp`          | Echoes every datagram back          | 9000                 |
| `reliable`     | Reliable UDP game with lanes        | 7777                 |
| `http`         | JSON API with routes                | 8080                 |
| `smartfox`     | SmartFoxServer 2X server            | 9933                 |
| `smartfox-pro` | SmartFoxServer Pro server           | 9339                 |
| `photon`       | Photon name, master and game server | Photon's usual ports |
| `sharded`      | SmartFoxServer 2X over every core   | 9933                 |

Every server but `photon` reads `PORT`:

```sh
PORT=4000 bun run dev
```

The last four also get `@netifyjs/protocol`.

### TCP chat

Each line goes to everyone else, with a goodbye when the server stops. Try it with the [TCP client](#tcp-chat-client) or `nc`:

```sh
nc localhost 9000
```

See [TCP](/transports/tcp).

### WebSocket chat

The same room for browsers, using a topic. Run this in two tabs:

```js
const socket = new WebSocket('ws://localhost:8080/chat')
socket.onmessage = (event) => console.log(event.data)
socket.send('hello')
```

See [WebSocket](/transports/websocket).

### UDP echo

Sends each datagram back, flushing once per burst.

```sh
nc -u 127.0.0.1 9000
```

See [UDP](/transports/udp).

### Reliable UDP game

A game on [Reliable UDP](/transports/reliable). Chat uses a reliable ordered lane. Positions use an unreliable sequenced lane that drops late ones. The [reliable client](#reliable-udp-client) uses the same lanes.

### HTTP server

`GET /` and `GET /health`, with a 404 for anything else. Replies are built in `src/reply`.

```sh
curl localhost:8080/health
```

See [HTTP](/transports/http).

### SmartFoxServer 2X

A [SmartFoxServer 2X](/protocols/smartfox-2x) server for existing clients. The `game` zone is in `src/zones`, and `src/score` has a score extension. Point a client at port 9933, zone `game`.

### SmartFoxServer Pro

The same game for [SmartFoxServer Pro](/protocols/smartfox-pro). The `game` zone has a lobby and a two seat room, and `src/score` has a JSON extension. A client calls `sendXtMessage('game', 'score', { points: 10 }, 'json')`. Point it at port 9339, zone `game`.

### Photon server

A [Photon](/protocols/photon) name, master and game server in one process.

| Server | UDP  | TCP  |
| ------ | ---- | ---- |
| Name   | 5058 | 4533 |
| Master | 5055 | 4530 |
| Game   | 5056 | 4531 |

| Variable    | What it is                                          |
| ----------- | --------------------------------------------------- |
| `TOKEN_KEY` | Key the servers seal login tokens with              |
| `HMAC_KEY`  | Key that signs the tokens                           |
| `ADDRESS`   | Address clients get sent to, `127.0.0.1` by default |

`.env` fills the keys with random values. Set `ADDRESS` to the public address for remote clients.

### Sharded SmartFox

The SmartFoxServer 2X game over a [cluster](/scaling/clustering), one shard per worker on the same port. A zone lives on one shard, and players on any shard can join it. Zones sit in [slots](/scaling/membership#slots) and move between shards with their players. See [Protocols and scaling](/protocols/scaling).

| Variable  | What it is                                   |
| --------- | -------------------------------------------- |
| `PORT`    | Port every shard listens on, 9933 by default |
| `WORKERS` | How many shards, one per core by default     |

On Ctrl+C each shard hands its zones to the others before closing. The test puts players from two shards in one zone.

## Clients

Each client talks to the server of the same name on its default port.

| Name           | What it does                            | Settings                       |
| -------------- | --------------------------------------- | ------------------------------ |
| `tcp`          | Sends what you type, prints the room    | `HOST`, `PORT`                 |
| `websocket`    | The same over WebSocket                 | `URL`                          |
| `udp`          | Sends what you type, prints replies     | `HOST`, `PORT`                 |
| `reliable`     | Chats and sends a position each second  | `HOST`, `PORT`                 |
| `http`         | Calls `/` and `/health` and prints them | `HOST`, `PORT`                 |
| `smartfox`     | Bot that logs in, joins and scores      | `HOST`, `PORT`, `NAME`         |
| `smartfox-pro` | The same bot for SmartFoxServer Pro     | `HOST`, `PORT`, `NAME`         |
| `photon`       | Bot that joins a room and chats         | `HOST`, `PORT`, `NAME`, `ROOM` |

`HOST` defaults to `127.0.0.1`. Without `NAME`, a bot picks one like `bot-417`.

### TCP chat client

A `Bootstrap` that prints each line it gets. Run two against the [TCP chat](#tcp-chat). See [Clients](/guide/clients#tcp).

### WebSocket chat client

The WebSocket codec on a `Bootstrap`. `connect` resolves after the upgrade. `URL` defaults to `ws://127.0.0.1:8080/chat`, and `wss` turns TLS on.

### UDP client

A `DatagramBootstrap` socket tied to one server. It keeps running if the server goes away.

### Reliable UDP client

Uses the lanes of the [reliable server](#reliable-udp-game). Typed lines go on the chat lane and a position goes out each second. It sees the server hang up through `PeerDisconnected`.

### HTTP client

Sends `GET` requests over one keep-alive connection with `HttpClientCodec`. In your own code, `fetch` is usually enough.

### SmartFoxServer 2X bot

Handshakes, logs in to `game` and joins `Lobby`. Every two seconds it sends points to the score extension and prints the total. The bot is an `@on` class in `src/bot`.

### SmartFoxServer Pro bot

Joins the first free room and sends its score as a JSON extension message.

### Photon bot

Logs in with `PhotonClient` and joins or makes the room in `ROOM`. Typed lines go to the room as events. Run two against the [Photon server](#photon-server).

## Next

- [Create a project](/cli/create)
- [Shut down cleanly](/recipes/shutdown)
