---
title: Resume after a dropped connection
description: 'Bring players back to the same session after a dropped connection, with every packet delivered once and in order, over TCP, WebSocket and reliable UDP.'
---

# Resume

A phone switching from wifi to mobile data drops its connection. With `resumable()` on both ends, `ProtocolClient` reconnects and the player carries on in the same `Session`. Packets sent by either side in between arrive once, in order.

::: code-group

```ts twoslash [server.ts]
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
import {
  BinaryProtocol,
  Closed,
  Dropped,
  Opened,
  PacketDispatcher,
  ProtocolServer,
  Returned,
  when,
  type Session,
} from '@netifyjs/protocol'

/**
 * Keeps track of who's around
 * @class
 */
class Lobby {
  /**
   * Greets someone new
   * @param session the player
   */
  @when<Opened>(Opened)
  public opened(session: Session): void {
    session.send(Chat.of({ text: 'Welcome' }))
  }

  /**
   * Their connection went
   * @param session the player
   */
  @when<Dropped>(Dropped)
  public dropped(session: Session): void {
    session.send(Chat.of({ text: 'You missed this' }))
  }

  /**
   * They made it back
   */
  @when<Returned>(Returned)
  public returned(): void {
    console.log('back again')
  }

  /**
   * They're gone for good
   */
  @when<Closed>(Closed)
  public closed(): void {
    console.log('left')
  }
}

await ProtocolServer.listen({
  protocol: BinaryProtocol.of({ length: 2, opcode: 1 })
    .add<Chat>(1, Chat)
    .resumable({ timeout: 30_000 }),
  dispatcher: PacketDispatcher.of().add<Lobby>(new Lobby()),
  tcp: { port: 7000 },
})
```

```ts twoslash [client.ts]
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
import { BinaryProtocol, ProtocolClient } from '@netifyjs/protocol'

const client = ProtocolClient.connect('tcp://127.0.0.1:7000', {
  protocol: BinaryProtocol.of({ role: 'client', length: 2, opcode: 1 })
    .add<Chat>(1, Chat)
    .resumable(),
})

client.onDrop((): void => {
  console.log('reconnecting')
})

client.onReturn((): void => {
  console.log('back in the game')
})
```

:::

The session keeps its `user`, its rooms and its attributes. Sending to a dropped player is fine, and `session.dropped` tells you they're away.

## What fires

| What happens                       | Server      | Client              |
| ---------------------------------- | ----------- | ------------------- |
| First connection                   | `Opened`    | `onOpen`            |
| The connection drops               | `Dropped`   | `onDrop`            |
| They're back in time               | `Returned`  | `onReturn`          |
| They took too long                 | `Closed`    | `onClose`, `onOpen` |
| The server calls `suspend()`       | `Suspended` | `onDrop`            |
| They reach the next server         | `Restored`  | `onReturn`          |
| The server calls `session.close()` | `Closed`    | `onClose`           |
| The client calls `close()`         | `Closed`    | nothing             |

`Closed` fires once per session, after `timeout` if nobody comes back.

## Restart without kicking anyone

Give the server somewhere to keep sessions, and call `suspend()` in place of `close()`. The next server picks each player up on their first reconnect.

```ts twoslash
import { Entity, Field, type Protocol } from '@netifyjs/protocol'
class Player extends Entity.of({ name: Field.string(), gold: Field.int32() }) {}
declare const protocol: Protocol
// ---cut---
import { Cluster } from '@netifyjs/netify'
import {
  FileSessionStore,
  PacketDispatcher,
  ProtocolServer,
  Restored,
  Suspended,
  when,
  type Session,
} from '@netifyjs/protocol'

type Saved = {
  /**
   * What they're called
   */
  readonly name: string

  /**
   * What they own
   */
  readonly gold: number
}

/**
 * Takes players along to the next server
 * @class
 */
class Moving {
  /**
   * The server is stopping
   * @param session the player
   * @param event keeps them
   */
  @when<Suspended>(Suspended)
  public suspended(session: Session<Player>, event: Suspended): void {
    const { user } = session
    if (user !== null) event.keep({ name: user.name, gold: user.gold })
  }

  /**
   * They're on this server now
   * @param session the player
   * @param event what was kept
   */
  @when<Restored>(Restored)
  public restored(session: Session<Player>, event: Restored): void {
    session.user = new Player(event.data as Saved)
  }
}

const server = await ProtocolServer.listen({
  protocol,
  dispatcher: PacketDispatcher.of<Player>().add<Moving>(new Moving()),
  sessions: FileSessionStore.of('./sessions'),
  tcp: { port: 7000 },
})

Cluster.onStop(async (): Promise<void> => {
  await server.suspend()
})
```

`suspend()` lets running handlers finish, stores every session and hangs up. Packets on their way in either direction arrive once, in order, on whichever server is next.

| Store               | Works for                                                 |
| ------------------- | --------------------------------------------------------- |
| `FileSessionStore`  | Restarts on one machine, clusters included                |
| `RedisSessionStore` | Rolling deploys over several machines, on Redis 6.2 or up |
| Your own            | Anything with `put` and an atomic `take`                  |

`RedisSessionStore` takes `{ redis }`, like Bun's `RedisClient`.

If anyone else can write to the folder or to Redis, give both servers the same `secret` of 16 characters or more:

```ts
FileSessionStore.of('./sessions', { secret })
new RedisSessionStore({ redis, secret })
```

Sessions are then signed, and one that was changed is refused with `Session signature does not match`. They aren't encrypted. Sessions stored before you add or change the secret are refused too.

What to know:

- `keep` takes plain JSON. Players it isn't called for get `Closed`, and start over.
- Rooms and [entities](/protocols/entities) belong to the old server. Join rooms and call `watch` again in `Restored`.
- A player the old server didn't have, or one on another protocol version, gets `Opened`.
- The client only sees `onDrop` and `onReturn`. The new server has to be up within `timeout`.
- A crash skips `suspend()`, so those sessions are gone.

## Limits

| Option                 | Default | What it sets                                                             |
| ---------------------- | ------- | ------------------------------------------------------------------------ |
| `timeout`              | `30000` | Milliseconds a dropped session waits                                     |
| `maxPackets`           | `1024`  | Most packets kept per session                                            |
| `maxBytes`             | 1 MiB   | Most bytes kept per session                                              |
| `maxDropped`           | `10000` | Most dropped sessions waiting at once                                    |
| `maxDroppedPerAddress` | None    | Most dropped sessions waiting from one address                           |
| `maxLookupsPerAddress` | None    | Lookups in the store and on other shards one address gets in ten seconds |

The client takes `maxPackets` and `maxBytes`. A session that goes over a limit ends, and the player starts a new one.

The limits per address are off by default because players at a school, on mobile data or behind a web proxy often share one. Past `maxDroppedPerAddress`, that address's oldest session makes room, starting with players who haven't logged in. Past `maxLookupsPerAddress`, the client is disconnected with `Too many resume attempts` and can try again. IPv6 addresses count per /64, and [PROXY protocol](/scaling/safety) addresses are used when there are any. Unix sockets have no address and aren't counted. To cap connections themselves, set `maxConnectionsPerAddress` on `tcp` or `websocket`.

## Good to know

- With [`versioned()`](/protocols/versions) on both ends, sessions add no round trip. Without it, `client.ready` waits one for the server to open the session.
- On [reliable UDP](/protocols/udp), only packets on ordered lanes are kept. Unreliable ones are still lost.
- A session lives in one process. On [shards](/protocols/scaling), a player who lands on the wrong one is sent back to theirs.
- Clients without `resumable()` can still connect if both ends use [`versioned()`](/protocols/versions), and get a new session each time. Without it, the server hangs up on them with `Resume is missing`.

## Next

- [Entities](/protocols/entities), which carry on after a drop too
- [Clients](/protocols/clients), with the reconnect settings
