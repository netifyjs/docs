---
title: Packets
description: 'Describe packets once with typed fields and limits, and every format reads, writes and checks them from that schema.'
---

# Packets

A packet is a class built from its fields. Every format reads and writes it from the same schema and checks each value on the way in and out.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

/**
 * A line said in a room
 * @class
 */
class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}

const chat = Chat.of({ room: 7, text: 'hi' })
chat.text
//   ^?
```

Fields go on the wire in the order you write them. `Chat.of` takes every field by name and TypeScript knows each one's type.

## Fields

| Builder                                                                 | Holds                    | On binary wires                               |
| ----------------------------------------------------------------------- | ------------------------ | --------------------------------------------- |
| `Field.int8()` to `Field.uint32()`                                      | `number`                 | 1, 2 or 4 bytes                               |
| `Field.float32()`, `Field.float64()`                                    | `number`                 | 4 or 8 bytes                                  |
| `Field.quantized({ min, max, bits })`                                   | `number`                 | 1, 2 or 4 byte unsigned integer               |
| `Field.varint()`, `Field.varuint()`                                     | `number`                 | 1 to 8 bytes, zigzag for signed               |
| `Field.int64()`, `Field.uint64()`                                       | `bigint`                 | 8 bytes                                       |
| `Field.boolean()`                                                       | `boolean`                | 1 byte, 0 or 1                                |
| `Field.string({ min, max, pattern, format, ascii, noControl, prefix })` | `string`                 | UTF-8 after a 1, 2 or 4 byte length           |
| `Field.bytes({ length })` or `{ min, max, prefix }`                     | `Uint8Array`             | Fixed byte count, or bytes after their length |
| `Field.uuid()`                                                          | `string`                 | 16 raw bytes                                  |
| `Field.flags(['muted', 'ready'])`                                       | `FlagMap<T>`             | 1, 2 or 4 byte unsigned bitmask               |
| `Field.date({ min, max })`                                              | `Date`                   | 8 byte signed epoch ms                        |
| `Field.choice<'red' \| 'blue'>([...])`                                  | One of the names         | Its index in 1 or 2 bytes                     |
| `Field.literal<'move'>('move')`                                         | Exactly that value       | Nothing                                       |
| `Field.list<T>(item, { min, max, prefix })`                             | `T[]`                    | A count, then each item                       |
| `Field.set<T>(item, { min, max, prefix })`                              | `ReadonlySet<T>`         | A count, then each unique item                |
| `Field.tuple<[A, B]>([a, b])`                                           | `[A, B]`                 | Each item in order                            |
| `Field.map<K, V>(key, value, { min, max, prefix })`                     | `Map<K, V>`              | A count, then each key and value              |
| `Field.union<[A, B]>([a, b])`                                           | `A \| B`                 | The member's index, then its value            |
| `Field.discriminated(tag, variants)`                                    | One of the variant types | 1 byte variant index, then its fields         |
| `Field.optional<T>(inner)`                                              | `T \| null`              | A flag byte, then the value                   |
| `Field.packet<P>(Type)`                                                 | Another packet           | Its fields inline                             |
| `Field.json({ depth, prefix })`                                         | Any JSON value           | JSON text after its length                    |
| `Field.default<T>(inner, value)`                                        | `T`                      | Same as `inner`                               |
| `Field.transform<W, T>(inner, { decode, encode })`                      | `T`                      | `inner`'s form of the encoded value           |
| `Field.custom<T>({ ... })`                                              | Whatever you read        | Whatever you write                            |

`prefix` is the size of the length, 2 by default. `Field.bytes({ prefix: 0 })` takes the rest of the packet and has to be its last field. `Field.bytes({ length })` writes an exact byte count with no prefix and can sit anywhere in a packet.

Numbers take `{ min, max }` inside their width. `Field.quantized({ min, max, bits })` packs a bounded float into an unsigned integer of `1` to `32` bits, writing 1 byte up to 8 bits, 2 bytes up to 16 bits and 4 bytes above that.

`Field.string` also accepts built-in linear-time checks with no regex backtracking: `format` (`'uuid'`, `'email'`, `'url'`, `'ip'`, `'hex'` or `'alphanumeric'`), `ascii: true` and `noControl: true`. Patterns always match the whole string.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

/**
 * A player picking a seat
 * @class
 */
class Sit extends Packet.of({
  id: Field.uuid(),
  table: Field.uint16({ max: 500 }),
  seat: Field.uint8({ min: 1, max: 6 }),
  angle: Field.quantized({ min: 0, max: 360, bits: 12 }),
  name: Field.string({
    min: 3,
    max: 16,
    format: 'alphanumeric',
    ascii: true,
    noControl: true,
  }),
  flags: Field.flags(['ready', 'muted', 'spectator']),
  tags: Field.set<string>(Field.string({ max: 24 }), { max: 8 }),
  token: Field.bytes({ length: 16 }),
  joined: Field.date(),
}) {}
```

On JSON and XML, `Field.uuid()` is a canonical lowercase string, `Field.flags` is an object of booleans and `Field.date` is a UTC ISO 8601 string. On MessagePack, `Field.uuid()` stays 16 raw bytes, `Field.flags` stays an unsigned bitmask and `Field.date` is an integer millisecond timestamp. `Field.flags` rejects unknown high bits on decode and `Field.set` rejects duplicate items on every format.

## Nesting

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

/**
 * Somewhere on the map
 * @class
 */
class Point extends Packet.of({
  x: Field.float32(),
  y: Field.float32(),
}) {}

/**
 * Everyone a player can see
 * @class
 */
class Snapshot extends Packet.of({
  tick: Field.varuint(),
  players: Field.list<Point>(Field.packet<Point>(Point), { max: 64 }),
  target: Field.optional<Point>(Field.packet<Point>(Point)),
}) {}
```

## Unions

A union holds whichever member a value fits, tried in order.

```ts twoslash
import {
  Field,
  Packet,
  type NestedField,
  type NumberField,
  type TextField,
} from '@netifyjs/protocol'

/**
 * Walking somewhere
 * @class
 */
class Move extends Packet.of({
  kind: Field.literal<'move'>('move'),
  x: Field.int16(),
  y: Field.int16(),
}) {}

/**
 * Saying something
 * @class
 */
class Say extends Packet.of({
  kind: Field.literal<'say'>('say'),
  text: Field.string({ max: 64 }),
}) {}

/**
 * Everything a player did this turn
 * @class
 */
class Turn extends Packet.of({
  cmds: Field.list<string | number>(
    Field.union<[TextField, NumberField]>([
      Field.string({ max: 32 }),
      Field.int32(),
    ]),
    { max: 16 },
  ),
  action: Field.union<[NestedField<Move>, NestedField<Say>]>([
    Field.packet<Move>(Move),
    Field.packet<Say>(Say),
  ]),
}) {}
```

```json
{
  "type": "turn",
  "cmds": ["jump", 5],
  "action": { "kind": "say", "text": "gg" }
}
```

JSON and MessagePack tell members apart by the value's shape.

| Value         | Member                                                                   |
| ------------- | ------------------------------------------------------------------------ |
| A list        | The only list or tuple member                                            |
| An object     | The only packet or map member, or the packet whose literal field matches |
| Anything else | The first other member that reads it                                     |

Adding a packet whose union JSON can't tell apart throws `Union is ambiguous`. Two packets need a literal field under the same name, like `kind` above. XML wraps each value in `<_0>`, `<_1>` and so on, naming the member.

Switch on the literal to find out which member you got. TypeScript narrows each case.

```ts
switch (turn.action.kind) {
  case 'move':
    walk(turn.action.x, turn.action.y)
    break
  case 'say':
    chat(turn.action.text)
    break
}
```

`typeof` tells scalar members apart and `instanceof` works for packets. Members that share a type, like `Field.uint8()` and `Field.float64()`, need `field.pick(value)`, which gives the index of the member that writes it.

### Tagged packet unions

`Field.discriminated(tag, variants)` picks a packet class by a single tag lookup on every format without trial-parsing each member. The variant packets don't need a literal field of their own.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

/**
 * Walking somewhere
 * @class
 */
class Walk extends Packet.of({
  x: Field.int16(),
  y: Field.int16(),
}) {}

/**
 * Emoting in a room
 * @class
 */
class Emote extends Packet.of({
  name: Field.string({ max: 24 }),
}) {}

/**
 * One player action
 * @class
 */
class Action extends Packet.of({
  payload: Field.discriminated('kind', {
    walk: Walk,
    emote: Emote,
  }),
}) {}

const action = Action.of({ payload: Walk.of({ x: 4, y: -2 }) })
if (action.payload instanceof Walk) {
  console.log(action.payload.x, action.payload.y)
}
```

Binary wires write a 1 byte variant index followed by the variant's fields. JSON, XML and MessagePack carry the `tag` property alongside the variant's fields.

## Defaults and transforms

Every field also has `.optional()`, `.default(value)` and `.transform({ decode, encode })` methods matching `Field.optional`, `Field.default` and `Field.transform`.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

/**
 * Who a player is
 * @class
 */
class Profile extends Packet.of({
  name: Field.string({ max: 16 }),
  bio: Field.string({ max: 120 }).optional(),
  level: Field.uint8({ max: 99 }).default(1),
  colour: Field.uint32().transform<string>({
    decode: (wire: number): string => `#${wire.toString(16).padStart(6, '0')}`,
    encode: (value: string): number => Number.parseInt(value.slice(1), 16),
  }),
}) {}

const profile = Profile.of({ name: 'ada', bio: null, colour: '#ff8800' })
profile.level
//      ^?
```

`Packet.of` lets you skip a field with a default, and JSON, XML and MessagePack peers can leave it out. Binary wires always carry it. A default the field refuses throws `Default is invalid`.

A transform checks the wire value against `inner` and runs its own rules on the packet value. A `decode` that throws, or hands back a value that doesn't encode again, closes the connection with `Field is invalid`.

## Rules

`check` adds a rule to any field. A rule gives the reason a value fails, or null. Any [Standard Schema](https://standardschema.dev) validator works too, like a zod, valibot or arktype schema.

```ts twoslash
import { type StandardSchema } from '@netifyjs/protocol'
declare const z: { email(): StandardSchema }
// ---cut---
import { Field, Packet } from '@netifyjs/protocol'

/**
 * A new account
 * @class
 */
class Signup extends Packet.of(
  {
    name: Field.string({ min: 3, max: 16 }),
    email: Field.string({ max: 254 }).check(z.email()),
    low: Field.uint8().check((value: number): string | null =>
      value % 2 === 0 ? null : 'Number is odd',
    ),
    high: Field.uint8(),
  },
  {
    check: (packet: {
      readonly low: number
      readonly high: number
    }): string | null =>
      packet.low <= packet.high ? null : 'Range is backwards',
  },
) {}
```

`check` hands back a new field and leaves the old one alone. The second argument to `Packet.of` holds rules across fields, run once every field fits. A Standard Schema's first issue becomes the message, and validators that need to `await` throw `Check is async`.

## Checks

A value that breaks a rule closes the connection on the way in and throws on the way out.

| Message                                   | Cause                                                   |
| ----------------------------------------- | ------------------------------------------------------- |
| `Number is out of range`                  | Outside `min` and `max` or the field's width            |
| `Number is not whole`                     | A fraction in an integer field                          |
| `Number is not finite`                    | `NaN` or `Infinity` in a float                          |
| `Text is too short`, `too long`           | Outside `min` and `max`, in UTF-16 units                |
| `Text does not match`                     | Fails `pattern` or `format`                             |
| `Text is not ASCII`                       | Non-ASCII character with `ascii: true`                  |
| `Text contains control characters`        | Control character with `noControl: true`                |
| `Bytes are invalid`, `too short`, `long`  | Not a `Uint8Array`, or outside `length`, `min` or `max` |
| `UUID is invalid`                         | Not a 36 character hyphenated UUID                      |
| `Flags are invalid`                       | Missing flag, non-boolean value or unknown wire bit     |
| `Date is invalid`, `Date is out of range` | Invalid `Date` or ISO timestamp, or outside `min`/`max` |
| `List is too long`                        | More items than `max`                                   |
| `Set is too long`, `Item is repeated`     | Over `max`, or the same item twice                      |
| `Choice is unknown`                       | Not one of the names                                    |
| `Value is unexpected`                     | Not the literal's value                                 |
| `Value matches no member`                 | Fits none of a union's members                          |
| `Variant is unknown`                      | Unknown tag or packet class in a discriminated field    |
| `Tuple is invalid`                        | Not a list of the tuple's length                        |
| `Map is too long`, `Key is repeated`      | Over `max`, or the same key twice                       |
| `Value is too deep`, `Key is invalid`     | JSON past `depth`, or a `__proto__` key                 |
| `Field is unknown`                        | A text format sent a field the schema lacks             |
| `Field is missing`                        | A text format left out a field                          |

Binary lists, sets and maps check their count before reading a single item. Map keys can be text, UUIDs, choices, literals or numbers, and on JSON they're object keys.

Use `accepts` to check a single field, or `validate` and `tryOf` on a packet class to check raw input before building an instance.

```ts twoslash
import { Field, Packet } from '@netifyjs/protocol'

/**
 * A player picking a seat
 * @class
 */
class Sit extends Packet.of({
  seat: Field.uint8({ min: 1, max: 6 }),
}) {}

const seat = Field.uint8({ min: 1, max: 6 })
seat.accepts(7)
seat.refusal(7)
//   ^?

const reason = Sit.validate({ seat: 9 })
const attempt = Sit.tryOf({ seat: 3 })
if (attempt.ok) {
  console.log(attempt.packet.seat)
} else {
  console.log(attempt.reason)
}
```

## Filtered broadcasts

`PacketGroup.sendWhere` encodes a packet once and sends it to members matching a predicate.

```ts twoslash
import { Field, JsonProtocol, Packet, type Session } from '@netifyjs/protocol'

type Player = { readonly team: string }

class Alert extends Packet.of({ text: Field.string({ max: 120 }) }) {}
const protocol = JsonProtocol.of().add<Alert>('alert', Alert)
const room = protocol.group<Player>()

room.sendWhere(
  Alert.of({ text: 'Flag captured' }),
  (session: Session<Player>): boolean => session.user?.team === 'red',
)
```

If no member matches the predicate, the packet isn't encoded at all.

## Named rooms

`PacketRooms` manages named rooms backed by `PacketGroup` instances and drops a session from every room automatically once `session.closed` settles.

```ts twoslash
import {
  Field,
  JsonProtocol,
  Packet,
  PacketRooms,
  type Session,
} from '@netifyjs/protocol'

type Player = { readonly team: string }

class Alert extends Packet.of({ text: Field.string({ max: 120 }) }) {}
const protocol = JsonProtocol.of().add<Alert>('alert', Alert)

const rooms = PacketRooms.of<Player>({
  protocol,
  maxRooms: 500,
  maxMembersPerRoom: 32,
  maxRoomsPerSession: 4,
})

declare const session: Session<Player>
if (rooms.join('arena-1', session)) {
  rooms.send('arena-1', Alert.of({ text: 'Match started' }), {
    except: session,
  })
  rooms.sendWhere(
    'arena-1',
    Alert.of({ text: 'Team ping' }),
    (member: Session<Player>): boolean => member.user?.team === 'red',
  )
}
```

| Option               | Default           | What it sets                                                 |
| -------------------- | ----------------- | ------------------------------------------------------------ |
| `protocol`           | From the session  | Protocol encoding room broadcasts                            |
| `link`               | None              | `ShardLink` bridging room joins and broadcasts across shards |
| `topicPrefix`        | `'netify:rooms:'` | Link topic prefix isolating multiple room managers           |
| `slowConsumer`       | Queue             | Backpressure policy (`'queue'`, `'drop'` or `'close'`)       |
| `maxRooms`           | `0` (unlimited)   | Most active rooms allowed at once                            |
| `maxMembersPerRoom`  | `0` (unlimited)   | Most members allowed in a single room                        |
| `maxRoomsPerSession` | `0` (unlimited)   | Most rooms a single session can belong to                    |
| `maxNameLength`      | `256`             | Maximum room name length in code units, `0` for unlimited    |

`join` returns `false` if the session is inactive or blocked by a cap. `leave` and `leaveAll` delete a room once its last member goes.

Pass a `ShardLink` in `link` to share rooms across shards. Each shard tracks which remote shards hold members for each room, encodes a broadcast once and relays raw wire bytes only to shards with subscribers. Call `await rooms.close()` on shutdown, or pass `rooms` to `Shutdown.watch`.

## Session attributes

`session.attributes` gives each session its own `AttributeMap`, allocated on first use and shared across handlers and guards. That keeps state per session even on UDP, where many sessions share one channel.

```ts twoslash
import { AttributeKey } from '@netifyjs/netify'
import { type Session } from '@netifyjs/protocol'

const roomKey = new AttributeKey<string>('room')

declare const session: Session
session.attributes.set<string>(roomKey, 'lobby')
const current = session.attributes.get<string>(roomKey)
console.log(current)
```

## Batching sends

`session.sendMany` encodes and sends an ordered list of packets, flushing a stream channel once at the end.

```ts twoslash
import { Field, Packet, type Session } from '@netifyjs/protocol'

class WelcomeNote extends Packet.of({ text: Field.string({ max: 120 }) }) {}
class SyncTick extends Packet.of({ tick: Field.uint32() }) {}

declare const session: Session
session.sendMany([
  WelcomeNote.of({ text: 'Welcome back' }),
  SyncTick.of({ tick: 42 }),
])
```

## Introspection and JSON Schema

Call `protocol.describe()` for a structured summary of a protocol and its registered packets, or `schema.describe()` and `schema.toJsonSchema()` on any packet's `schema`.

```ts twoslash
import { Field, JsonProtocol, Packet } from '@netifyjs/protocol'

class Chat extends Packet.of({
  room: Field.uint16(),
  text: Field.string({ max: 200 }),
}) {}

const protocol = JsonProtocol.of().add<Chat>('chat', Chat)
const summary = protocol.describe()
const jsonSchema = Chat.schema.toJsonSchema()
console.log(summary.format, jsonSchema.type)
```

## Request and reply (RPC)

Call `rpc()` on both ends of a protocol to send a request packet and await a correlated reply with `session.ask`. A matched `@on` handler sends its return value back as the reply.

```ts twoslash
import {
  Field,
  JsonProtocol,
  Packet,
  on,
  type Session,
} from '@netifyjs/protocol'

/**
 * Looks up a player's score
 * @class
 */
class GetScore extends Packet.of({ name: Field.string({ max: 16 }) }) {}

/**
 * Returns the player's score
 * @class
 */
class ScoreReply extends Packet.of({ points: Field.uint32() }) {}

const protocol = JsonProtocol.of()
  .add<GetScore>('getScore', GetScore)
  .add<ScoreReply>('scoreReply', ScoreReply)
  .rpc({ timeout: 3000, maxPending: 256 })

/**
 * Answers score lookups
 * @class
 */
class Leaderboard {
  /**
   * Returns a ScoreReply packet for the RPC caller
   * @param session who asked
   * @param packet the lookup request
   */
  @on<GetScore>(GetScore)
  public getScore(session: Session, packet: GetScore): ScoreReply {
    return ScoreReply.of({ points: packet.name.length * 10 })
  }
}

declare const session: Session
const controller = new AbortController()
const reply = await session.ask<ScoreReply>(GetScore.of({ name: 'ada' }), {
  timeout: 1500,
  signal: controller.signal,
})
console.log(reply.points)
```

| Option       | Where            | Default | What it sets                                    |
| ------------ | ---------------- | ------- | ----------------------------------------------- |
| `timeout`    | `protocol.rpc()` | `5000`  | Default ms before an unanswered request rejects |
| `maxPending` | `protocol.rpc()` | `1024`  | Most concurrent in-flight requests per session  |
| `timeout`    | `session.ask()`  | Default | Per-call timeout override in ms                 |
| `signal`     | `session.ask()`  | None    | `AbortSignal` cancelling this request early     |

If a handler throws, returns nothing or is blocked by a guard, the caller's promise rejects with the error message. Pending calls reject if the session closes.

## Delta state sync

`DeltaCodec` encodes only the fields that changed between two states, prefixed with a dirty-field bitmask. It works on any binary-compatible packet class with 1 to 32 fields, using a 1 byte mask up to 8 fields, 2 bytes up to 16 and 4 bytes up to 32.

`DeltaTracker` holds a state object across ticks, tracking the last flushed baseline. Call `patch` or `update` as state changes, `snapshot` for newly joined players and `flush` once a tick to get the sparse patch and advance the baseline (or `null` when nothing changed).

```ts twoslash
import { DeltaCodec, DeltaTracker, Field, Packet } from '@netifyjs/protocol'

/**
 * One player's replicated state
 * @class
 */
class PlayerState extends Packet.of({
  x: Field.float32(),
  y: Field.float32(),
  health: Field.uint16({ max: 1000 }),
  grounded: Field.boolean(),
}) {}

const initial = PlayerState.of({ x: 0, y: 0, health: 100, grounded: true })
const codec = DeltaCodec.of<PlayerState>(PlayerState)
const tracker = DeltaTracker.of<PlayerState>(PlayerState, initial)

const snapshot = tracker.snapshot()
let clientState = codec.decodeFull(snapshot)

tracker.patch({ x: 12.5, health: 95 })
const patch = tracker.flush()
if (patch !== null) {
  clientState = codec.apply(clientState, patch)
}

const direct = codec.encodeDiff(
  initial,
  PlayerState.of({ x: 12.5, y: 0, health: 95, grounded: true }),
)
console.log(clientState.x, direct?.length ?? 0)
```

`encodeFull` writes a full snapshot and `encodeDiff` writes only changed fields, returning `null` if both states match. `apply` accepts either a full snapshot or a sparse delta patch and validates the reconstructed packet against its schema.

## Session resume and replay

`SessionResume` issues HMAC-SHA256 signed `id.nonce.sig` reconnection tokens and buffers unacknowledged outbound frames in a bounded replay ring per session.

```ts twoslash
import {
  Field,
  JsonProtocol,
  Packet,
  SessionResume,
  type Session,
} from '@netifyjs/protocol'

type Player = { readonly name: string }

/**
 * An event pushed to the client
 * @class
 */
class Notice extends Packet.of({
  seq: Field.uint32(),
  text: Field.string({ max: 120 }),
}) {}

const protocol = JsonProtocol.of().add<Notice>('notice', Notice)

const resumes = SessionResume.of<Player>({
  secret: Bun.env['RESUME_SECRET'] ?? 'replace-with-at-least-16-bytes',
  ttlMs: 30_000,
  maxBufferPackets: 64,
  maxBufferBytes: 65_536,
  onExpire: (user: Player | null, sessionId: string): void => {
    console.log(`expired ${user?.name ?? sessionId}`)
  },
})

declare const session: Session<Player>
const token = resumes.issue(session)

const packet = Notice.of({ seq: 1, text: 'Match found' })
const bytes = protocol.encode(packet)
if (bytes !== null) {
  const seq = resumes.record(session, bytes)
  session.send(packet)
  resumes.ack(session, seq)
}

resumes.detach(session)

declare const replacement: Session<Player>
const result = resumes.resume(token, replacement, 0)
if (result.ok) {
  console.log(result.token, result.user?.name, result.replayed)
}

resumes.close()
```

| Option             | Default         | What it sets                                             |
| ------------------ | --------------- | -------------------------------------------------------- |
| `secret`           | Required        | HMAC-SHA256 signing key, at least 16 bytes               |
| `ttlMs`            | `30000`         | Milliseconds a detached session remains resumable        |
| `maxBufferPackets` | `64`            | Most unacknowledged outbound frames kept per session     |
| `maxBufferBytes`   | `65536`         | Most unacknowledged outbound bytes kept per session      |
| `maxSessions`      | `10000`         | Cap on active and parked sessions, `0` for unlimited     |
| `onExpire`         | None            | Called with `(user, sessionId)` when a parked one lapses |
| `logger`           | `ConsoleLogger` | Where a failed `onExpire` is reported                    |

`issue` binds a live session and returns a signed token. `record` stores an encoded outbound frame in the replay ring and returns its monotonic sequence number, evicting the oldest buffered frames once either cap is reached. `ack` discards frames up to the client's confirmed sequence number.

Closing a tracked session parks its `session.user` snapshot and replay ring automatically, or you can call `detach` explicitly. `resume` verifies the token in constant time, rotates the nonce so every token is single-use, restores `nextSession.user`, drops frames up to `lastAckSeq` and replays the rest onto the new session. Call `forget` on explicit logout and `close` on shutdown.

## Custom fields

Give a custom field a check and the forms you need. `read` and `write` are for binary wires, `parse` and `serialize` for JSON, XML and MessagePack.

```ts twoslash
import { Field, type PacketReader, type PacketWriter } from '@netifyjs/protocol'

const colour = Field.custom<number>({
  refusal: (value: unknown): string | null =>
    typeof value === 'number' && value >= 0 && value <= 0xffffff
      ? null
      : 'Colour is invalid',
  read: (reader: PacketReader): number => reader.uint32(),
  write: (value: number, writer: PacketWriter): void => {
    writer.uint32(value)
  },
  parse: (raw: unknown): number =>
    typeof raw === 'string' ? Number.parseInt(raw.slice(1), 16) : Number.NaN,
  serialize: (value: number): string =>
    `#${value.toString(16).padStart(6, '0')}`,
})
```

A format refuses to add a packet whose custom field has no form for it.

## Next

- [Formats](/protocols/formats): binary, JSON, XML and MessagePack from the same packets
- [Your own protocol](/protocols/custom): a wire format none of them cover
