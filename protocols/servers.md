---
title: Protocol servers
description: 'Serve one protocol over TCP, TLS, WebSocket and reliable UDP with a single call, then drain and close every listener together.'
---

# Servers

`ProtocolServer.listen` starts every transport you name. They share one protocol and one dispatcher, and players on different transports can be in the same room.

```ts twoslash
import {
  BinaryProtocol,
  Field,
  Packet,
  PacketDispatcher,
  ProtocolServer,
  on,
  type Session,
} from '@netifyjs/protocol'

/**
 * A line of chat
 * @class
 */
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}

/**
 * Answers chat lines
 * @class
 */
class Echo {
  /**
   * Says a line back
   * @param session who said it
   * @param packet their line
   */
  @on<Chat>(Chat)
  public chat(session: Session, packet: Chat): void {
    session.send(packet)
  }
}

const server = await ProtocolServer.listen({
  protocol: BinaryProtocol.of({ length: 2, opcode: 1 }).add<Chat>(1, Chat),
  dispatcher: PacketDispatcher.of().add<Echo>(new Echo()),
  tcp: { port: 7000 },
  websocket: { port: 7001, path: '/play' },
  udp: { port: 7000 },
})

console.log(server.connections)
```

Leave out the transports you don't need. If one port is taken, the listeners that did open are closed again and `listen` throws `Listen failed` with the reason as its `cause`.

## Settings

| Transport   | Takes                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------------- |
| `tcp`       | Everything [`ServerBootstrap`](/transports/tcp) binds with, `tls` included                                     |
| `websocket` | Everything [`WebSocketBootstrap`](/transports/websocket) takes, like `path`                                    |
| `udp`       | An address, `reliable` for [lanes and limits](/transports/reliable), and `lanes` for [packets](/protocols/udp) |

Each one also takes `channel` for connection settings and `setup` for handlers that go in front of the codec.

With [`versioned()`](/protocols/versions) or [`resumable()`](/protocols/resume), a client that hasn't finished the handshake after 10 seconds is disconnected with `Handshake timed out`. Set `handshakeTimeout` next to `tcp` to change that, or to `0` to wait forever.

`nameOf` goes there too. It says what the [inspector](/production/inspector) calls a session, in place of `session.user.name`.

```ts twoslash
import type { BinaryProtocol, PacketDispatcher } from '@netifyjs/protocol'
declare const protocol: BinaryProtocol
declare const dispatcher: PacketDispatcher
// ---cut---
import { IdleStateHandler, type Channel } from '@netifyjs/netify'
import { ProtocolServer } from '@netifyjs/protocol'

const server = await ProtocolServer.listen({
  protocol,
  dispatcher,
  tcp: {
    port: 7000,
    setup: (channel: Channel): void => {
      channel.pipeline.addLast<IdleStateHandler>(
        'idle',
        new IdleStateHandler({ readerIdle: 30_000 }),
      )
    },
  },
})
```

## Shutting down

`drain` stops taking new players and waits for the ones already on. `close` hangs up on everyone. A server fits straight into [`Shutdown`](/recipes/shutdown).

```ts twoslash
import type { ProtocolServer } from '@netifyjs/protocol'
declare const server: ProtocolServer
// ---cut---
import { Shutdown } from '@netifyjs/netify'

Shutdown.watch([server])
```

| Member                    | What it is                                                                              |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `tcp`, `websocket`, `udp` | Each listener, or null                                                                  |
| `connections`             | Players connected across all of them                                                    |
| `sessionOf(connection)`   | Session on a channel or a UDP peer, or null                                             |
| `dispatcher`              | The dispatcher you passed in                                                            |
| `drain(options?)`         | Waits for players to leave                                                              |
| `suspend(timeout?)`       | Stores sessions for [the next server](/protocols/resume#restart-without-kicking-anyone) |
| `close()`                 | Hangs up on everyone and frees the ports                                                |

## Next

- [Clients](/protocols/clients) that connect to it
- [Resume](/protocols/resume) for players on bad connections
- [Entities](/protocols/entities) to share a world with them
