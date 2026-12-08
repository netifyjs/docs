---
title: Guards
description: 'Rate limit packets per player, per key or across processes, and run your own checks in front of a handler, all as decorators.'
---

# Guards

A guard sits in front of a handler and can turn a packet away before it runs. You write it as a decorator under `@on` or `@keyed`, and the dispatcher builds it in when you `add` the handler. Handlers without guards run exactly as before.

## Rate limits

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
type Player = { readonly name: string }
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
import { limit, on, type Session } from '@netifyjs/protocol'

/**
 * A chat room
 * @class
 */
class Room {
  /**
   * Passes a line on
   * @param session who said it
   * @param packet their line
   */
  @on<Chat>(Chat)
  @limit<Chat>(10, 'second')
  public chat(session: Session<Player>, packet: Chat): void {
    console.log(packet.text)
  }
}
```

Each session gets 10 `Chat` packets a second, sent in a burst or spread out. Anything over that is dropped.

| Argument        | What it is                                         |
| --------------- | -------------------------------------------------- |
| `count`         | Most packets in a window                           |
| `per`           | `'second'`, `'minute'`, `'hour'` or a number of ms |
| `options.key`   | What's counted, each session by default            |
| `options.store` | Where counts live, this process by default         |

A per-session count lives on the session and goes away with it. Plain UDP makes a session for every datagram, so there the count goes by the sender's address.

## Counting by key

`key` counts something other than the session, like the account or the room.

```ts twoslash
import { Field, Packet, limit, on, type Session } from '@netifyjs/protocol'
type Player = { readonly name: string }
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
/**
 * A chat room
 * @class
 */
class Room {
  /**
   * Passes a line on
   * @param session who said it
   * @param packet their line
   */
  @on<Chat>(Chat)
  @limit<Chat, Player>(30, 'minute', {
    /**
     * Counts each account, whichever connection it uses
     * @param session who said it
     */
    key: (session: Session<Player>): string => session.user?.name ?? 'guest',
  })
  public chat(session: Session<Player>, packet: Chat): void {
    console.log(packet.text)
  }
}
```

Keys start with the handler's class and method, like `Room.chat:ada`, so two handlers never share a count.

## Stores

A `LimitStore` keeps the counts. `MemoryLimitStore` is the default and keeps them in this process. To share them between shards or machines, write your own with `take`. It counts one packet and says whether it's within the limit, straight away or as a promise.

This one uses Redis through Bun's `RedisClient`, with a fixed window per key. One script counts the packet and starts the window, so a key can't be left without an expiry.

```ts twoslash
import type { LimitStore } from '@netifyjs/protocol'
// ---cut---
import { RedisClient } from 'bun'

/**
 * Counts in Redis, shared by every shard
 * @class
 */
class RedisLimitStore implements LimitStore {
  /**
   * Counts a hit and starts the window on the first one
   */
  private static readonly script: string = `
    local hits = redis.call('INCR', KEYS[1])
    if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
    return hits
  `

  /**
   * Where the counts live
   */
  private readonly redis: RedisClient

  /**
   * @param redis a connected client
   */
  public constructor(redis: RedisClient) {
    this.redis = redis
  }

  /**
   * Counts one packet in this key's window
   * @param key who is counted
   * @param count most packets in a window
   * @param window how long a window lasts, in ms
   */
  public async take(
    key: string,
    count: number,
    window: number,
  ): Promise<boolean> {
    const hits: unknown = await this.redis.send('EVAL', [
      RedisLimitStore.script,
      '1',
      key,
      String(window),
    ])

    return Number(hits) <= count
  }
}

const store = new RedisLimitStore(new RedisClient())
```

Pass it as `store` with a `key`. A store that answers with a promise holds that client's later packets until it answers, the same as an `async` handler.

## Your own checks

`@guard` takes a function that returns why a packet is turned away, or null.

```ts twoslash
import { Field, Packet, limit, on, type Session } from '@netifyjs/protocol'
type Player = { readonly name: string }
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
import { guard } from '@netifyjs/protocol'

/**
 * Turns away anyone who hasn't logged in
 * @param session who sent it
 */
const loggedIn = (session: Session<Player>): string | null =>
  session.user === null ? 'Login is needed' : null

/**
 * A chat room
 * @class
 */
class Room {
  /**
   * Passes a line on
   * @param session who said it
   * @param packet their line
   */
  @on<Chat>(Chat)
  @guard<Chat, Player>(loggedIn)
  @limit<Chat>(10, 'second')
  public chat(session: Session<Player>, packet: Chat): void {
    console.log(packet.text)
  }
}
```

Guards run top to bottom and stop at the first one that turns the packet away. Put the cheap ones first. A check can also return a promise.

## Blocked packets

Turned away packets are dropped. Listen for `Blocked` to log them, or to hang up on a flood.

```ts twoslash
import type { Session } from '@netifyjs/protocol'
type Player = { readonly name: string }
// ---cut---
import { Blocked, when } from '@netifyjs/protocol'

/**
 * Watches for floods
 * @class
 */
class Watch {
  /**
   * Hangs up on anyone over a rate limit
   * @param session who sent it
   * @param event what was turned away and why
   */
  @when<Blocked>(Blocked)
  public blocked(session: Session<Player>, event: Blocked): void {
    if (event.reason === 'Rate is limited') void session.close()
  }
}
```

| Reason            | From     |
| ----------------- | -------- |
| `Rate is limited` | `@limit` |
| Your own text     | `@guard` |

## Mistakes

These throw as the class is defined or added, never on a packet.

| Error                            | Cause                                         |
| -------------------------------- | --------------------------------------------- |
| `Guard needs a route`            | A guard on a method without `@on` or `@keyed` |
| `Event cannot be guarded`        | A guard on a `@when` listener                 |
| `Limit count is invalid`         | `count` isn't a whole number above 0          |
| `Limit window is invalid`        | `per` isn't a known name or a positive number |
| `Limit with a store needs a key` | A `store` without a `key`                     |

## Next

- [Across cores](/protocols/scaling): rooms on shards and players moving between them
- [Clients](/protocols/clients): connect to a protocol server
