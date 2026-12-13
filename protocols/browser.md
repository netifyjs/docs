---
title: Browser client
description: 'Share packet definitions between Bun and the browser with zero Node or Bun dependencies, typed RPC, version handshakes, automatic reconnect and shard handoff.'
---

# Browser client

`@netifyjs/protocol` ships a zero-dependency browser build that speaks the same wire formats as the Bun server. Define your packets once, share that file between server and frontend, and connect over WebSocket with typed listeners, RPC, handshakes, automatic reconnect and shard handoff.

## Shared packets

Write your packet classes once in a shared file using `@netifyjs/protocol`.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

/**
 * Joins a room
 * @class
 */
export class Join extends Packet.of({
  /**
   * Room name
   */
  room: Field.string({ min: 1, max: 32 }),
}) {}

/**
 * Confirms the room join
 * @class
 */
export class Joined extends Packet.of({
  /**
   * Players currently in the room
   */
  players: Field.uint16(),
}) {}

/**
 * A line sent to the room
 * @class
 */
export class Chat extends Packet.of({
  /**
   * Message text
   */
  text: Field.string({ max: 200 }),
}) {}
```

`@netifyjs/protocol` sets a `"browser"` export condition in `package.json`. Browser bundlers (Vite, esbuild, Webpack, Rollup and `bun build --target=browser`) resolve `import { Field, Packet } from '@netifyjs/protocol'` to the browser build automatically without pulling in Bun, Node or `Buffer` APIs.

The server and the browser import the same packet classes and wire them to matching protocols.

::: code-group

```ts twoslash [server.ts]
import { Field, Packet } from '@netifyjs/protocol'
class Join extends Packet.of({ room: Field.string({ min: 1, max: 32 }) }) {}
class Joined extends Packet.of({ players: Field.uint16() }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
import { WebSocketBootstrap, type WebSocketChannel } from '@netifyjs/netify'
import {
  BinaryProtocol,
  PacketDispatcher,
  on,
  type Session,
} from '@netifyjs/protocol'

const protocol = BinaryProtocol.of({ length: 2, opcode: 1 })
  .add<Join>(1, Join, 'client')
  .add<Joined>(2, Joined, 'server')
  .add<Chat>(3, Chat)
  .versioned({ version: 1, features: ['chat'] })
  .rpc({ timeout: 3000 })

/**
 * Handles room joins and chat lines
 * @class
 */
class RoomHandler {
  /**
   * Answers a join request
   * @param _session calling player
   * @param packet requested room
   */
  @on<Join>(Join)
  public join(_session: Session, packet: Join): Joined {
    console.log('joined', packet.room)
    return Joined.of({ players: 1 })
  }

  /**
   * Echoes chat lines
   * @param session sender
   * @param packet incoming line
   */
  @on<Chat>(Chat)
  public chat(session: Session, packet: Chat): void {
    session.send(packet)
  }
}

const dispatcher = PacketDispatcher.of().add<RoomHandler>(new RoomHandler())

await new WebSocketBootstrap()
  .options({ path: '/ws' })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline
      .addLast('protocol', protocol.websocket())
      .addLast('dispatch', dispatcher)
  })
  .bind({ port: 8080 })
```

```ts twoslash [client.ts]
import { Field, Packet } from '@netifyjs/protocol/browser/binary'
class Join extends Packet.of({ room: Field.string({ min: 1, max: 32 }) }) {}
class Joined extends Packet.of({ players: Field.uint16() }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
import {
  BrowserBinaryProtocol,
  ProtocolClient,
} from '@netifyjs/protocol/browser/binary'

const protocol = BrowserBinaryProtocol.of({ length: 2, opcode: 1 })
  .add<Join>(1, Join, 'client')
  .add<Joined>(2, Joined, 'server')
  .add<Chat>(3, Chat)
  .handshake({ versions: [1], features: ['chat'] })
  .rpc({ timeout: 3000 })

const client = ProtocolClient.connect('wss://game.example.com/ws', { protocol })

client.on<Chat>(Chat, (packet: Chat): void => {
  console.log(packet.text)
})

await client.ready

const joined = await client.ask<Joined>(Join.of({ room: 'lobby' }))
console.log(`${String(joined.players)} online`)

client.send(Chat.of({ text: 'hello' }))
```

:::

## Entrypoints and formats

Pick the single-format entrypoint that matches your server so your bundler omits the other wire codecs and schema describer.

| Import path                          | Protocol class               | Server match                      | Gzipped size |
| ------------------------------------ | ---------------------------- | --------------------------------- | ------------ |
| `@netifyjs/protocol/browser/binary`  | `BrowserBinaryProtocol`      | `BinaryProtocol.websocket()`      | ~20 KB       |
| `@netifyjs/protocol/browser/json`    | `BrowserJsonProtocol`        | `JsonProtocol.websocket()`        | ~21 KB       |
| `@netifyjs/protocol/browser/msgpack` | `BrowserMessagePackProtocol` | `MessagePackProtocol.websocket()` | ~23 KB       |
| `@netifyjs/protocol/browser`         | `BrowserProtocol` (all 3)    | Any of the three                  | ~29 KB       |

Every browser entrypoint exports `Field`, `Packet`, `Schema`, `Rules`, `ProtocolClient`, `DecoderError`, `EncoderError`, and the built-in handshake, RPC and handoff packets.

All browser codecs fall back cleanly when `eval` and `new Function` are disabled, so they run under strict Content Security Policies (`script-src 'self'`).

## Connecting and listening

`ProtocolClient.connect(url, options)` opens a browser `WebSocket`, decodes inbound frames with your protocol and delivers typed packet instances to listeners.

```ts twoslash
import {
  BrowserJsonProtocol,
  Field,
  Packet,
  ProtocolClient,
} from '@netifyjs/protocol/browser/json'

/**
 * Chat line packet
 * @class
 */
class Chat extends Packet.of({
  /**
   * Message body
   */
  text: Field.string({ max: 200 }),
}) {}

const protocol = BrowserJsonProtocol.of().add<Chat>('chat', Chat)

const client = ProtocolClient.connect('wss://game.example.com/ws', {
  protocol,
  protocols: ['game.v1'],
})

const stopOpen = client.onOpen((): void => {
  console.log('connected')
})

const stopChat = client.on<Chat>(Chat, (packet: Chat): void => {
  console.log(packet.text)
})

const stopError = client.onError((error: Error): void => {
  console.error(error.message)
})

const stopClose = client.onClose((code: number, reason: string): void => {
  console.log('closed', code, reason)
})

await client.ready
client.send(Chat.of({ text: 'hi' }))

stopChat()
stopOpen()
stopError()
stopClose()
client.close()
```

Every listener helper (`on`, `onOpen`, `onClose`, `onError`, `onHandshake`) returns an unsubscribe callback. `client.connected` reports whether the socket is open and past any configured handshake.

## RPC requests

Call `.rpc()` on both the server and browser protocol to enable correlated request/reply calls with `client.ask()`.

```ts twoslash
import {
  BrowserBinaryProtocol,
  Field,
  Packet,
  ProtocolClient,
} from '@netifyjs/protocol/browser/binary'

class Ping extends Packet.of({ sentAt: Field.uint32() }) {}
class Pong extends Packet.of({ sentAt: Field.uint32() }) {}

const protocol = BrowserBinaryProtocol.of({ length: 2, opcode: 1 })
  .add<Ping>(1, Ping, 'client')
  .add<Pong>(2, Pong, 'server')
  .rpc({ timeout: 5000, maxBody: 65_536 })

const client = ProtocolClient.connect('wss://game.example.com/ws', {
  protocol,
  rpcTimeout: 3000,
  maxPendingRpc: 256,
})

await client.ready

const controller = new AbortController()
const reply = await client.ask<Pong>(Ping.of({ sentAt: 100 }), {
  timeout: 1500,
  signal: controller.signal,
})
console.log(reply.sentAt)
```

Pending `ask()` calls reject when the timeout expires, the `AbortSignal` aborts, the server returns an error reply, or the socket disconnects. `maxPendingRpc` defaults to `1024` to cap queued requests.

## Handshake and features

Configure `.handshake({ versions, features })` on the protocol (or pass `handshake` in `ProtocolClient.connect()` options) to negotiate a protocol version and feature flags before application packets flow.

```ts twoslash
import {
  BrowserBinaryProtocol,
  Field,
  Packet,
  ProtocolClient,
} from '@netifyjs/protocol/browser/binary'

class Move extends Packet.of({ x: Field.int32(), y: Field.int32() }) {}

const protocol = BrowserBinaryProtocol.of({ length: 2, opcode: 1 })
  .add<Move>(1, Move)
  .handshake({ versions: [1, 2], features: ['chat', 'trading'] })

const client = ProtocolClient.connect('wss://game.example.com/ws', { protocol })

client.onHandshake((version: number, features: readonly string[]): void => {
  console.log(`agreed v${String(version)}`, features)
})

await client.ready

if (client.has('trading')) {
  console.log(`running v${String(client.version)}`)
}
```

When the server answers with `Refused`, `client.ready` rejects, `onError` receives the refusal reason and automatic reconnect stops.

## Automatic reconnect

Reconnect is enabled by default using exponential backoff (`initialDelay: 250`, `maxDelay: 10000`, unlimited attempts). On each reconnect, `ProtocolClient` re-runs any configured handshake before firing `onOpen`.

```ts twoslash
import {
  BrowserJsonProtocol,
  ProtocolClient,
} from '@netifyjs/protocol/browser/json'

const protocol = BrowserJsonProtocol.of()

const bounded = ProtocolClient.connect('wss://game.example.com/ws', {
  protocol,
  reconnect: {
    initialDelay: 500,
    maxDelay: 15_000,
    maxAttempts: 10,
  },
})

const manual = ProtocolClient.connect('wss://game.example.com/ws', {
  protocol,
  reconnect: false,
})
```

Calling `client.close()` cancels any scheduled reconnect timer and stays closed.

## Shard handoff

When a sharded server calls `session.move()`, a browser protocol with `.sharded()` follows `Move`, opens a WebSocket to the target shard, completes any configured handshake and sends `Arrive` with the handoff token automatically.

By default `ProtocolClient` restricts redirects to the same host and blocks `wss:` to `ws:` downgrades. Behind a reverse proxy that routes shards by path or subdomain, pass `resolveShardUrl(host, port)`.

```ts twoslash
import {
  BrowserBinaryProtocol,
  ProtocolClient,
} from '@netifyjs/protocol/browser/binary'

const protocol = BrowserBinaryProtocol.of({ length: 2, opcode: 1 }).sharded()

const client = ProtocolClient.connect('wss://game.example.com/shard/7001', {
  protocol,
  resolveShardUrl: (_host: string, port: number): string =>
    `wss://game.example.com/shard/${String(port)}`,
})
```

| Option               | Default | What it does                                                               |
| -------------------- | ------- | -------------------------------------------------------------------------- |
| `resolveShardUrl`    | unset   | Turns a `Move` host and port into the WebSocket URL to connect to          |
| `allowCrossHostMove` | `false` | Permits default handoffs to a different hostname without `resolveShardUrl` |
| `allowDowngrade`     | `false` | Permits handoffs from `wss:` to `ws:`                                      |

## Direct encoding without `ProtocolClient`

If you manage your own `WebSocket` or run codecs inside a `WebWorker`, call `encode()` and `decode()` straight on the browser protocol.

```ts twoslash
import {
  BrowserBinaryProtocol,
  Field,
  Packet,
} from '@netifyjs/protocol/browser/binary'

/**
 * Player coordinates
 * @class
 */
class Step extends Packet.of({
  /**
   * Horizontal position
   */
  x: Field.float32(),
  /**
   * Vertical position
   */
  y: Field.float32(),
}) {}

const protocol = BrowserBinaryProtocol.of({ length: 2, opcode: 1 }).add<Step>(
  1,
  Step,
)

const bytes = protocol.encode(Step.of({ x: 12.5, y: -4.25 }))
const packet = protocol.decode(bytes)
if (packet instanceof Step) {
  console.log(packet.x, packet.y)
}
```

## Testing with a custom WebSocket

Pass `webSocket` in `ProtocolClient.connect()` options to inject a mock or custom `BrowserSocketConstructor` in unit tests.

```ts twoslash
import {
  BrowserJsonProtocol,
  ProtocolClient,
  type BrowserSocketConstructor,
} from '@netifyjs/protocol/browser/json'

declare const MockSocket: BrowserSocketConstructor

const client = ProtocolClient.connect('ws://127.0.0.1:8080/ws', {
  protocol: BrowserJsonProtocol.of(),
  reconnect: false,
  webSocket: MockSocket,
})
```

## Next

- [Clients](/protocols/clients) for Bun-to-Bun protocol clients and load bots
- [Formats](/protocols/formats) for choosing between Binary, MessagePack, JSON and XML
- [Versions](/protocols/versions) for rolling out protocol changes safely
- [Across cores](/protocols/scaling) for shard handoff, rooms and `SessionRegistry`
