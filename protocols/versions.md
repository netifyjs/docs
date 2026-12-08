---
title: Protocol versions
description: 'Agree on a protocol version and optional features before any other packet, so outdated clients get a clear refusal instead of decode errors.'
---

# Versions

`versioned` makes every connection agree on a version before anything else. A client outside the server's range gets a refusal that says which versions it speaks, then the connection closes.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}
// ---cut---
import { JsonProtocol } from '@netifyjs/protocol'

const server = JsonProtocol.of()
  .add<Chat>('chat', Chat)
  .versioned({ version: 4, oldest: 2, features: ['replay', 'voice'] })

const client = JsonProtocol.of({ role: 'client' })
  .add<Chat>('chat', Chat)
  .versioned({ version: 3, oldest: 2, features: ['replay'] })
```

| Option     | Default   | What it is                     |
| ---------- | --------- | ------------------------------ |
| `version`  | Required  | Newest version this end speaks |
| `oldest`   | `version` | Oldest version it still speaks |
| `features` | `[]`      | Optional extras it supports    |

Versions run from 0 to 65535. Features are up to 32 names of lowercase letters, digits, `_`, `.` and `-`.

## How it goes

1. The client sends `Hello` with its versions and features as soon as it connects, or once a WebSocket upgrade finishes.
2. The server picks the newest version both speak and the features both have, and sends `Welcome`.
3. `Opened` fires on both ends with `session.version` and `session.features` set.

Nothing else reaches your handlers first. A connection that's refused never fires `Opened` or `Closed`.

```ts twoslash
import { Opened, when, type Session } from '@netifyjs/protocol'
// ---cut---
/**
 * Players coming in
 * @class
 */
class Lobby {
  /**
   * Turns on replays for clients that have them
   * @param session the new player
   */
  @when<Opened>(Opened)
  public opened(session: Session): void {
    if (session.features.has('replay'))
      console.log(`v${String(session.version)} with replays`)
  }
}
```

## Refusals

| Reason               | Cause                                            |
| -------------------- | ------------------------------------------------ |
| `Version is too old` | The client's newest is below the server's oldest |
| `Version is too new` | The client's oldest is above the server's newest |
| `Hello is missing`   | Some other packet came first                     |
| `Hello is invalid`   | The client's oldest is above its newest          |

`Refused` carries the reason and the server's `oldest` and `newest`. Catch it on the client with `@when`.

```ts twoslash
import { Refused, when, type Session } from '@netifyjs/protocol'
// ---cut---
/**
 * The client's side of the handshake
 * @class
 */
class Updater {
  /**
   * Asks the player to update
   * @param session the server
   * @param packet why it said no
   */
  @when<Refused>(Refused)
  public refused(session: Session, packet: Refused): void {
    console.log(
      `${packet.reason}, the server speaks ${String(packet.oldest)} to ${String(packet.newest)}`,
    )
  }
}
```

Without a listener the client gets `Version is refused` in `exceptionCaught`, with the packet as its `cause`. A client also hangs up with `Welcome is missing` if anything comes before the welcome, or `Version is unexpected` and `Feature is unexpected` if the server picks something it never offered. Either end hangs up with `Handshake is repeated` on a second hello or welcome.

## On the wire

| Format            | Hello, Welcome and Refused                                         |
| ----------------- | ------------------------------------------------------------------ |
| Binary            | The top three opcodes, like 253, 254 and 255 for a one byte opcode |
| JSON, MessagePack | `_hello`, `_welcome` and `_refused` as the `type`                  |
| XML               | `<_hello>`, `<_welcome>` and `<_refused>`                          |

Adding your own packet under one of these throws `Opcode is taken` or `Name is taken` on the end that reads it. The handshake runs over TCP, WebSocket and reliable UDP, with reliable UDP using the default lane. Plain UDP has no connections and skips it.

A [protocol of your own](/protocols/custom) overrides `reserve()` to add `Hello`, `Welcome` and `Refused` under keys it picks. Otherwise `versioned` throws `Protocol has no handshake`.

## Next

- [Clients](/protocols/clients): connect to a protocol server
- [UDP](/protocols/udp): packets over plain and reliable UDP
