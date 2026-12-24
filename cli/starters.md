---
title: Starters
description: 'The servers and clients you can start a project from, with their ports and settings.'
---

# Starters

Pick one when you [create a project](/cli/create), or pass `--kind` and `--template`. They all run on Bun and Node.js.

## Servers

| Name        | What it builds               | Port               |
| ----------- | ---------------------------- | ------------------ |
| `tcp`       | Line based chat room         | 9000               |
| `websocket` | Chat room for browsers       | 8080, path `/chat` |
| `udp`       | Echoes every datagram back   | 9000               |
| `reliable`  | Reliable UDP game with lanes | 7777               |
| `http`      | JSON API with routes         | 8080               |

Every server reads `PORT`:

```sh
PORT=4000 bun run dev
```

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

## Clients

Each client talks to the server of the same name on its default port.

| Name        | What it does                            | Settings       |
| ----------- | --------------------------------------- | -------------- |
| `tcp`       | Sends what you type, prints the room    | `HOST`, `PORT` |
| `websocket` | The same over WebSocket                 | `URL`          |
| `udp`       | Sends what you type, prints replies     | `HOST`, `PORT` |
| `reliable`  | Chats and sends a position each second  | `HOST`, `PORT` |
| `http`      | Calls `/` and `/health` and prints them | `HOST`, `PORT` |

`HOST` defaults to `127.0.0.1`.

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

## Next

- [Create a project](/cli/create)
- [Shut down cleanly](/recipes/shutdown)
