---
title: Starters
description: 'The servers and clients bun create @netifyjs can write, from a TCP chat room to SmartFoxServer Pro and Photon bots, with their ports and settings.'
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

Every server reads `PORT` if you set it, apart from `photon`:

```sh
PORT=4000 bun run dev
```

The last four need `@netifyjs/protocol` as well as Netify, and get both.

### TCP chat

A chat room over plain TCP. Each line someone sends goes to everyone else, and they get a goodbye when the server stops. Try it from two terminals with the [TCP client](#tcp-chat-client), or with `nc`:

```sh
nc localhost 9000
```

See [TCP](/transports/tcp) for more.

### WebSocket chat

The same chat room for browsers. Each socket subscribes to a topic and publishes what it gets to the rest. Open two tabs and run this in each console:

```js
const socket = new WebSocket('ws://localhost:8080/chat')
socket.onmessage = (event) => console.log(event.data)
socket.send('hello')
```

See [WebSocket](/transports/websocket) for more.

### UDP echo

Sends each datagram back to where it came from. It writes the replies as packets arrive and flushes them once per burst.

```sh
nc -u 127.0.0.1 9000
```

See [UDP](/transports/udp) for more.

### Reliable UDP game

A game server on [Reliable UDP](/transports/reliable). Chat goes on a reliable ordered lane. Positions go on an unreliable sequenced lane, where a late one gets dropped. The [reliable client](#reliable-udp-client) speaks the same lanes.

### HTTP server

A small JSON API with `GET /` and `GET /health`, and a 404 for anything else. The replies are built in one place, in `src/reply`.

```sh
curl localhost:8080/health
```

See [HTTP](/transports/http) for more.

### SmartFoxServer 2X

A [SmartFoxServer 2X](/protocols/smartfox-2x) server that existing SmartFox clients can log in to. The `game` zone and its rooms are set up in `src/zones`, and `src/score` has an extension that keeps each player's score. Point a client at port 9933 with the zone set to `game`.

### SmartFoxServer Pro

The same game for [SmartFoxServer Pro](/protocols/smartfox-pro) clients. The `game` zone has a lobby and a two seat game room, and `src/score` has a JSON extension that keeps each player's score. A client sends it with `sendXtMessage('game', 'score', { points: 10 }, 'json')`. Point a Pro client at port 9339 with the zone set to `game`.

### Photon server

A [Photon](/protocols/photon) name, master and game server in one process, on the ports Photon clients expect.

| Server | UDP  | TCP  |
| ------ | ---- | ---- |
| Name   | 5058 | 4533 |
| Master | 5055 | 4530 |
| Game   | 5056 | 4531 |

It reads these settings:

| Variable    | What it is                                          |
| ----------- | --------------------------------------------------- |
| `TOKEN_KEY` | Key the servers seal login tokens with              |
| `HMAC_KEY`  | Key that signs the tokens                           |
| `ADDRESS`   | Address clients get sent to, `127.0.0.1` by default |

The first two come filled in with random values in `.env`. Set `ADDRESS` to the server's public address once clients connect from other machines.

### Sharded SmartFox

The SmartFoxServer 2X game spread over a [cluster](/scaling/clustering) of workers. Each worker runs a shard on the same port. A zone lives on one shard at a time, and players connected to any shard can join it. Zones sit in [slots](/scaling/membership#slots), and they move between shards with their players. See [Protocols and scaling](/protocols/scaling) for how that works.

| Variable  | What it is                                   |
| --------- | -------------------------------------------- |
| `PORT`    | Port every shard listens on, 9933 by default |
| `WORKERS` | How many shards, one per core by default     |

On Ctrl+C each shard hands its zones to the others before it closes. The test starts two shards in one process and puts players from both in the same zone.

## Clients

Each client talks to the server starter of the same name on its default port. Start the server in one terminal and the client in another.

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

`HOST` is `127.0.0.1` unless you set it. A bot makes up a name like `bot-417` when `NAME` isn't set.

### TCP chat client

Connects with a `Bootstrap`, splits what comes back into lines and prints each one. Run two of them against the [TCP chat](#tcp-chat) and they talk to each other. See [Clients](/guide/clients#tcp) for more.

### WebSocket chat client

Runs the WebSocket codec on a `Bootstrap`, with a pipeline like the server's. It waits for the upgrade before `connect` resolves. `URL` defaults to `ws://127.0.0.1:8080/chat`, and a `wss` address turns TLS on.

### UDP client

Ties a UDP socket to one server with `DatagramBootstrap` and prints whatever comes back. UDP has no connection. It keeps running if the server goes away.

### Reliable UDP client

Lists the same lanes as the [reliable server](#reliable-udp-game). What you type goes on the chat lane, and a wandering position goes on the position lane once a second. It notices the server hanging up through `PeerDisconnected`.

### HTTP client

Sends `GET` requests over one keep-alive connection with `HttpClientCodec` and matches each response to its request. For calling an API from your own code, `fetch` is usually enough.

### SmartFoxServer 2X bot

Does what a SmartFox client does: handshake, login to `game`, then joins `Lobby`. Every two seconds it sends the score extension a few points and prints the total. The bot is a class with `@on` handlers in `src/bot`, ready to grow into a load test.

### SmartFoxServer Pro bot

The same bot for Pro. It logs in, joins the first free room and sends its score as a JSON extension message.

### Photon bot

Logs in with `PhotonClient`, joins the room in `ROOM` and makes it if nobody has yet. What you type goes to the others in the room as an event. Run two against the [Photon server](#photon-server) to see them chat.

## Next

- [Create a project](/cli/create) covers the prompts and options
- [Shut down cleanly](/recipes/shutdown) explains how the servers stop
