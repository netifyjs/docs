---
title: Protocol clients
description: 'Connect to your own protocol from Bun, Node.js or the browser with ProtocolClient. Listeners, requests, reconnects, waiting for replies in tests and load-test bots.'
---

# Clients

`ProtocolClient` connects to a [server](/protocols/servers) from Bun, Node.js or a [browser](/protocols/browser). The URL picks the transport.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

class Login extends Packet.of({ name: Field.string({ min: 1, max: 16 }) }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
import { BinaryProtocol, ProtocolClient } from '@netifyjs/protocol'

const protocol = BinaryProtocol.of({ role: 'client', length: 2, opcode: 1 })
  .add<Login>(1, Login)
  .add<Chat>(2, Chat)

const client = ProtocolClient.connect('tcp://127.0.0.1:7000', { protocol })

client.onOpen((): void => {
  client.send(Login.of({ name: 'ada' }))
})

client.on<Chat>(Chat, (packet: Chat): void => {
  console.log(packet.text)
})

await client.ready
client.send(Chat.of({ text: 'hello everyone' }))
```

| URL            | Transport                                                     |
| -------------- | ------------------------------------------------------------- |
| `tcp:`, `tls:` | A TCP or TLS stream                                           |
| `ws:`, `wss:`  | WebSocket                                                     |
| `udp:`         | [Reliable UDP](/transports/reliable), with the server's lanes |

`onOpen` runs on every fresh connection, reconnects included, so it's the place to log in. Every listener returns a function that removes it.

## Options

| Option           | Default       | What it sets                                                      |
| ---------------- | ------------- | ----------------------------------------------------------------- |
| `protocol`       | Required      | Your protocol, with `role: 'client'`                              |
| `reconnect`      | `true`        | Whether to reconnect, or the delays and attempts                  |
| `connectTimeout` | `10000`       | Milliseconds a connection may take to open                        |
| `rpcTimeout`     | `5000`        | Milliseconds to wait for each reply                               |
| `maxPendingRpc`  | `1024`        | Most requests in flight at once                                   |
| `tls`            | none          | Certificates and checks for `tls:` and `wss:`                     |
| `headers`        | none          | Extra headers on the WebSocket upgrade                            |
| `protocols`      | none          | WebSocket subprotocols to offer                                   |
| `maxMessageSize` | Largest frame | Largest WebSocket message, 64 KiB unless you raise the frame size |
| `reliable`       | none          | Lanes, limits and encryption for `udp:`                           |
| `lanes`          | none          | A `Map` from packet class to lane for `udp:`                      |

Moves between shards have [their own options](/protocols/browser#shard-handoff).

## Requests

With `.rpc()` on both ends, `ask` sends a packet and waits for the answer.

```ts twoslash
import { Field, Packet, type ProtocolClient } from '@netifyjs/protocol'

class Buy extends Packet.of({ item: Field.uint16() }) {}
class Bought extends Packet.of({ gold: Field.uint32() }) {}
declare const client: ProtocolClient
// ---cut---
const bought = await client.ask<Bought>(Buy.of({ item: 7 }), { timeout: 2000 })

console.log(bought.gold)
```

It rejects on a timeout, an error from the server, an aborted `signal` or a lost connection.

## Reconnecting

The client reconnects on its own, waiting longer after each failure. A dropped player gets a new session on the server, unless both ends are [resumable](/protocols/resume).

| Listener      | When it runs                                    |
| ------------- | ----------------------------------------------- |
| `onOpen`      | A new session is ready                          |
| `onDrop`      | The connection went, and the session is waiting |
| `onReturn`    | The same session carries on                     |
| `onClose`     | The session ended, with a code and reason       |
| `onHandshake` | A [version](/protocols/versions) was agreed     |
| `onError`     | Something went wrong                            |

`client.close()` hangs up and stays closed, without calling `onClose`.

## Waiting for a reply

An inbox keeps packets for whoever asks. That's handy in tests.

```ts twoslash
import { Field, Packet, type ProtocolClient } from '@netifyjs/protocol'

class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
declare const client: ProtocolClient
// ---cut---
const inbox = client.inbox()

client.send(Chat.of({ text: 'ping' }))

const echo = await inbox.next<Chat>(Chat, {
  timeout: 1000,
  where: (packet: Chat): boolean => packet.text === 'ping',
})
```

It keeps 1024 packets unless you pass a `limit`. Waits fail after 5 seconds, or as soon as the client closes.

## Load testing

One process can run hundreds of clients.

```ts twoslash
import { Field, Packet, type Protocol } from '@netifyjs/protocol'

class Login extends Packet.of({ name: Field.string({ min: 1, max: 16 }) }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
declare const protocol: Protocol
// ---cut---
import { ProtocolClient, type ClientInbox } from '@netifyjs/protocol'

/**
 * One connected bot
 */
type Bot = {
  /**
   * Its connection
   */
  readonly client: ProtocolClient
  /**
   * What it has heard
   */
  readonly inbox: ClientInbox
}

const bots: Bot[] = []

for (let index = 0; index < 200; index++) {
  const client = ProtocolClient.connect('tcp://127.0.0.1:7000', { protocol })
  const inbox = client.inbox()
  await client.ready

  client.send(Login.of({ name: `bot-${String(index)}` }))
  bots.push({ client, inbox })
}

const started = performance.now()
for (const bot of bots) bot.client.send(Chat.of({ text: 'ping' }))

for (const bot of bots) {
  for (let heard = 0; heard < bots.length; heard++) {
    await bot.inbox.next<Chat>(Chat)
  }
}

console.log(`${(performance.now() - started).toFixed(1)} ms for every line`)

for (const bot of bots) bot.client.close()
```

The chat room sends every line to everyone. Each bot sends one and waits to hear all 200.

::: tip
Run the bots on a different machine. On the same one they compete with the server for CPU.
:::

Start bots gradually, or you only measure logins. Check `ulimit -n` on both machines. For UDP, raise the server's receive buffer or drops show up as latency.

## Your own pipeline

Every format also works on a plain [`Bootstrap`](/guide/clients). Add `protocol.codec()` and a `PacketDispatcher`, like on a server.

## Next

- [Browser](/protocols/browser): bundle sizes and what differs there
- [Entities](/protocols/entities): the world on the client's side
- [Resume](/protocols/resume): keep the session through a drop
