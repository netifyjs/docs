---
title: Guards
description: 'Rate limit packets per player, per key or across processes, and run your own checks in front of a handler, all as decorators.'
---

# Guards

A guard sits in front of a handler or class and can turn a packet away before it runs. Put `@Guards.limit` or `@Guards.guard` directly on a method for one-off checks, or create a typed scope once with `Guards.for<U>()` to share your session user type across classes and methods. Handlers without guards run exactly as before.

## Rate limits

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
type Player = { readonly name: string }
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
import { Guards, on, type Session } from '@netifyjs/protocol'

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
  @Guards.limit<Chat>(10, 'second')
  public chat(session: Session<Player>, packet: Chat): void {
    console.log(packet.text)
  }
}
```

Each session gets 10 `Chat` packets a second, sent in a burst or spread out. Anything over that is dropped.

| Argument         | What it is                                         |
| ---------------- | -------------------------------------------------- |
| `count`          | Most units in a window                             |
| `per`            | `'second'`, `'minute'`, `'hour'` or a number of ms |
| `options.key`    | What's counted, each session by default            |
| `options.store`  | Where counts live, this process by default         |
| `options.weight` | Units consumed by one packet, 1 by default         |

A per-session count lives on the session and goes away with it. Plain UDP makes a session for every datagram, so there the count goes by the sender's address.

## Weighted limits

Pass `weight` when some packets cost more than others, like long messages or heavy searches. The function returns how many units the packet spends against `count`.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
type Player = { readonly name: string }
class Search extends Packet.of({
  query: Field.string({ max: 120 }),
  limit: Field.uint8({ min: 1, max: 50 }),
}) {}
// ---cut---
import { Guards, on, type Session } from '@netifyjs/protocol'

/**
 * Searches the item catalogue
 * @class
 */
class Market {
  /**
   * Charges one unit per requested row
   * @param session who searched
   * @param packet their search terms
   */
  @on<Search>(Search)
  @Guards.limit<Search>(100, 'minute', {
    weight: (packet: Search): number => packet.limit,
  })
  public search(session: Session<Player>, packet: Search): void {
    console.log(packet.query)
  }
}
```

A weight that isn't a positive finite number, or that exceeds `count`, is turned away with `Rate is limited`.

## Counting by key

`key` counts something other than the session, like the account or the room.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
type Player = { readonly name: string }
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
import { Guards, on, type Session } from '@netifyjs/protocol'

const guards = Guards.for<Player>()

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
  @guards.limit<Chat>(30, 'minute', {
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

A `LimitStore` keeps the counts. `MemoryLimitStore` is the default and keeps up to `100_000` keys in this process. It pins keys that have reached their limit and evicts quiet single-hit entries first, so a flood of spoofed addresses can't push blocked offenders out of memory.

To share counts across shards or machines, use the built-in `RedisLimitStore`. It runs an atomic GCRA script in Redis using Redis server time, and falls back to a local `MemoryLimitStore` if Redis is unreachable.

```ts twoslash
import { ConsoleLogger } from '@netifyjs/netify'
import { RedisLimitStore } from '@netifyjs/protocol'
import { RedisClient } from 'bun'

const store = new RedisLimitStore({
  redis: new RedisClient(),
  prefix: 'game:limit',
  onError: 'fallback',
  fallbackMaxEntries: 10_000,
  logger: new ConsoleLogger(),
})
```

| Option               | Default          | What it sets                                                    |
| -------------------- | ---------------- | --------------------------------------------------------------- |
| `redis`              | Required         | Bun `RedisClient` or any Node client with `send(command, args)` |
| `prefix`             | `'netify:limit'` | Prefix added before every key                                   |
| `onError`            | `'fallback'`     | `'fallback'`, `'deny'`, `'allow'` or `'throw'` if Redis fails   |
| `fallbackMaxEntries` | `100000`         | Capacity of the local fallback `MemoryLimitStore`               |
| `logger`             | None             | Receives a warning on Redis errors                              |

Pass `store` alongside `key` in `@guards.limit`. A store that answers with a promise holds that client's later packets until it answers, the same as an `async` handler. You can also write a custom `LimitStore` with `take(key, count, window, cost?)`.

## Your own checks

`@guards.guard` takes a function that returns why a packet is turned away, or null.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
type Player = { readonly name: string }
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
// ---cut---
import { Guards, on, type Session } from '@netifyjs/protocol'

const guards = Guards.for<Player>()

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
  @guards.guard<Chat>(loggedIn)
  @guards.limit<Chat>(10, 'second')
  public chat(session: Session<Player>, packet: Chat): void {
    console.log(packet.text)
  }
}
```

Guards run top to bottom and stop at the first one that turns the packet away. Put the cheap ones first. A check can also return a promise.

## Class-level guards

Put `@guards.guard`, `@guards.limit` or `@guards.requires` on a handler class to guard every `@on` and `@keyed` route on it. Class-level guards run before method-level guards, and base class guards run before derived ones. `@when` listeners are skipped.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
type Player = { readonly name: string }
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
class Emote extends Packet.of({ kind: Field.string({ max: 32 }) }) {}
// ---cut---
import { Guards, on, type Session } from '@netifyjs/protocol'

const guards = Guards.for<Player>()

/**
 * Turns away anyone who hasn't logged in
 * @param session who sent it
 */
const loggedIn = (session: Session<Player>): string | null =>
  session.user === null ? 'Login is needed' : null

/**
 * Social actions that share a login check and rate limit
 * @class
 */
@guards.guard(loggedIn)
@guards.limit(20, 'second', {
  /**
   * Counts each account across the class
   * @param session who sent it
   */
  key: (session: Session<Player>): string => session.user?.name ?? 'guest',
})
class Social {
  /**
   * Passes a line on
   * @param session who said it
   * @param packet their line
   */
  @on<Chat>(Chat)
  public chat(session: Session<Player>, packet: Chat): void {
    console.log(packet.text)
  }

  /**
   * Plays an emote
   * @param session who triggered it
   * @param packet their emote
   */
  @on<Emote>(Emote)
  public emote(session: Session<Player>, packet: Emote): void {
    console.log(packet.kind)
  }
}
```

A class-level `@guards.limit` shares one budget across every packet route on the class. Only add a method guard when one route needs an extra check of its own. You can also destructure `const { guard, limit, requires } = Guards.for<Player>()` if you prefer bare decorator names. Adding a guarded class that has no `@on` or `@keyed` routes throws `Guard needs a route`.

## Version and feature checks

`@Guards.requires` (or `@guards.requires` on a scoped `Guards.for<U>()`) gates a route or handler class on the version and features agreed during the handshake. Inside a handler, `session.has(feature)` checks for a single agreed feature.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'
type Player = { readonly name: string }
class Offer extends Packet.of({ item: Field.uint32() }) {}
class Escrow extends Packet.of({ item: Field.uint32() }) {}
// ---cut---
import { Guards, on, type Session } from '@netifyjs/protocol'

/**
 * Handles player trades
 * @class
 */
@Guards.requires({ version: 2, feature: 'trading' })
class Trading {
  /**
   * Starts a direct trade offer
   * @param session who sent it
   * @param packet the item offered
   */
  @on<Offer>(Offer)
  public offer(session: Session<Player>, packet: Offer): void {
    if (session.has('preview')) console.log('preview', packet.item)
  }

  /**
   * Starts an escrow trade
   * @param session who sent it
   * @param packet the item held in escrow
   */
  @on<Escrow>(Escrow)
  @Guards.requires({ features: ['escrow'], reason: 'Escrow is needed' })
  public escrow(session: Session<Player>, packet: Escrow): void {
    console.log('escrow', packet.item)
  }
}
```

| Option     | Default            | What it checks                                        |
| ---------- | ------------------ | ----------------------------------------------------- |
| `version`  | None               | Minimum negotiated protocol version, whole number ≥ 1 |
| `feature`  | None               | Single negotiated feature name                        |
| `features` | None               | List of negotiated feature names                      |
| `reason`   | Default guard text | Custom refusal reason passed to `Blocked`             |

Without `reason`, an older or unnegotiated version refuses with `Version is too old` and a missing feature refuses with `Feature is missing`.

## Blocked packets

Turned away packets are dropped. Listen for `Blocked` to log them, or to hang up on a flood.

```ts twoslash
type Player = { readonly name: string }
// ---cut---
import { Blocked, when, type Session } from '@netifyjs/protocol'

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

| Reason               | From                                    |
| -------------------- | --------------------------------------- |
| `Rate is limited`    | `@Guards.limit` / `@guards.limit`       |
| `Version is too old` | `@Guards.requires` / `@guards.requires` |
| `Feature is missing` | `@Guards.requires` / `@guards.requires` |
| Your own text        | `@Guards.guard` / `@guards.guard`       |

## Invalid packets

By default, a packet that fails decoding or validation closes the connection. Pass `invalid` on a protocol or on `Packet.of` to drop bad frames or emit an `Invalid` event instead.

| Option          | Default   | What it does                                               |
| --------------- | --------- | ---------------------------------------------------------- |
| `action`        | `'close'` | `'close'`, `'drop'` or `'emit'` on a framed decode failure |
| `maxPerSession` | `0`       | Invalid packets allowed before closing, `0` for unlimited  |

A per-packet `invalid` option in `Packet.of(fields, { invalid })` overrides the protocol's policy for that packet. Listen for `Invalid` with `@when` to warn or ban repeat offenders.

```ts twoslash
import { Field, JsonProtocol, Packet } from '@netifyjs/protocol'
type Player = { readonly name: string }
class Chat extends Packet.of(
  { text: Field.string({ max: 200 }) },
  { invalid: { action: 'emit', maxPerSession: 5 } },
) {}
// ---cut---
import { Invalid, when, type Session } from '@netifyjs/protocol'

const protocol = JsonProtocol.of({
  invalid: { action: 'emit', maxPerSession: 5 },
}).add<Chat>('chat', Chat)

/**
 * Tracks malformed packets per session
 * @class
 */
class Moderation {
  /**
   * Logs bad frames and disconnects repeat offenders
   * @param session who sent the bad frame
   * @param event failure details, raw payload and count
   */
  @when<Invalid>(Invalid)
  public invalid(session: Session<Player>, event: Invalid): void {
    console.warn(event.reason, event.count, event.raw.length)
    if (event.count >= 3) void session.close()
  }
}
```

`event.reason` holds the validation message, `event.count` starts at `1` per session, `event.error` holds the `DecoderError` and `event.raw` holds a copy of the offending frame payload bounded by `maxFrameLength`.

## Middleware

`PacketDispatcher.use` registers an interceptor that wraps every matched route handler in registration order.

```ts twoslash
import { PacketDispatcher, type MiddlewareContext } from '@netifyjs/protocol'

type Player = { readonly name: string }

const dispatcher = PacketDispatcher.of<Player>().use(
  async (
    context: MiddlewareContext<Player>,
    next: () => void | Promise<void>,
  ): Promise<void> => {
    const start = performance.now()
    await next()
    const elapsed = performance.now() - start
    console.log(`${context.route} took ${elapsed.toFixed(2)} ms`)
  },
)
```

`context` exposes `session`, `packet` and the matched `route` name. Middleware runs around `@on` and `@keyed` routes, including RPC calls, and skips lifecycle events.

## Mistakes

These throw as the class is defined or added, never on a packet.

| Error                            | Cause                                                 |
| -------------------------------- | ----------------------------------------------------- |
| `Guard needs a route`            | A guard on a method without `@on` or `@keyed`         |
| `Event cannot be guarded`        | A guard on a `@when` listener                         |
| `Limit count is invalid`         | `count` isn't a whole number above 0                  |
| `Limit window is invalid`        | `per` isn't a known name or a positive number         |
| `Limit with a store needs a key` | A `store` without a `key`                             |
| `Requirement is missing`         | `Guards.requires` with neither `version` nor features |
| `Version is invalid`             | `Guards.requires` `version` isn't a whole number ≥ 1  |
| `Feature is invalid`             | `Guards.requires` feature name is empty               |

## Next

- [Across cores](/protocols/scaling): rooms on shards and players moving between them
- [Clients](/protocols/clients): connect to a protocol server
