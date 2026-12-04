---
title: SmartFoxServer Pro on Netify
description: 'Run SmartFoxServer Pro clients against a Netify server. Zones, rooms, variables, buddy lists, extension messages and BlueBox, configured in TypeScript.'
---

# SmartFoxServer Pro

`@netifyjs/protocol/smartfox/pro` speaks the SmartFoxServer Pro wire protocol and does the server's side of it: zones, rooms, logins, room and user variables, buddy lists, public and private chat, moderation, and BlueBox for clients behind HTTP proxies. Your clients keep their `SmartFoxClient` API. Your extensions become TypeScript classes.

## What maps to what

| SmartFoxServer Pro                  | Netify                                         |
| ----------------------------------- | ---------------------------------------------- |
| A `<Zone>` in `config.xml`          | An entry in the object you give `Zones.of`     |
| `<Room>` entries                    | `rooms`                                        |
| A custom login extension            | `authenticator`                                |
| `handleRequest` for `str` messages  | `@raw('command')`                              |
| `handleRequest` for `json` messages | `@json('command')`                             |
| `handleRequest` for `xml` messages  | `@object('command')`                           |
| `sendResponse` to a room            | `zone.tell(room, packet)`                      |
| `sendResponse` to one user          | `zone.send(user.id, packet)` or `session.send` |
| The Flash policy file               | The `policy` option on `SmartFoxPro.server`    |
| BlueBox                             | `BlueBox` and `WebHandler`                     |

## A server

```ts twoslash
import { ServerBootstrap, type Channel } from '@netifyjs/netify'
import { PacketDispatcher, type Session } from '@netifyjs/protocol'
import {
  type LoginAttempt,
  LoginVerdict,
  RawReply,
  type RawRequest,
  SmartFoxPro,
  type SmartFoxProCodec,
  type User,
  Zone,
  Zones,
  raw,
} from '@netifyjs/protocol/smartfox/pro'

/**
 * Passes each move on to the room
 * @class
 */
class MoveHandler {
  /**
   * Tells the room where a user went
   * @param session who moved
   * @param packet their move
   */
  @raw('move')
  public move(session: Session<User>, packet: RawRequest): void {
    const zone = Zone.holding(session)
    const user = session.user
    if (zone === null || user === null) return
    if (!zone.inside(user, packet.room)) return

    const [x = '0', y = '0'] = packet.parameters
    zone.tell(
      packet.room,
      RawReply.of(['move', String(packet.room), String(user.id), x, y]),
    )
  }
}

const smartfox = SmartFoxPro.server()
const dispatcher = PacketDispatcher.of<User>()

/**
 * Builds a client's pipeline
 * @param channel the new connection
 */
const setup = (channel: Channel): void => {
  channel.pipeline
    .addLast<SmartFoxProCodec>('smartfox', smartfox.codec())
    .addLast<PacketDispatcher<User>>('game', dispatcher)
}

const zones = Zones.of(
  smartfox,
  {
    game: {
      maxUsers: 5000,
      rooms: [
        { name: 'Square', maxUsers: 50 },
        { name: 'Arena', maxUsers: 2, maxSpectators: 20, game: true },
      ],
      /**
       * Lets guests in, and members with the right password
       * @param attempt the login
       */
      authenticator: (attempt: LoginAttempt): LoginVerdict =>
        attempt.password === '' || attempt.matches('secret')
          ? LoginVerdict.accept(attempt.name)
          : LoginVerdict.refuse('Password is wrong'),
    },
  },
  { setup },
)

zones.serve(dispatcher).add<MoveHandler>(new MoveHandler())

await new ServerBootstrap().childHandler(setup).bind({ port: 9339 })
```

`zones.serve(dispatcher)` adds the handlers for every system request: version check, login, room list, join, leave, create, chat, variables, buddies and the rest. It returns the dispatcher, and your own handlers go on after.

Point a client at port 9339 and log into the `game` zone. It gets the room list, joins `Square` and chats with no game code from you.

## Zones

Each key in the config is a zone clients can log into. Everything is optional.

| Option          | What it does                                                                     |
| --------------- | -------------------------------------------------------------------------------- |
| `maxUsers`      | Most users online at once                                                        |
| `maxRooms`      | Most rooms open at once                                                          |
| `rooms`         | Rooms that are open from the start                                               |
| `guests`        | Gives a login with no name a guest name, on by default                           |
| `guestPrefix`   | What guest names start with                                                      |
| `counts`        | Tells everyone about room head counts, on by default                             |
| `authenticator` | Decides who gets in, anyone by default                                           |
| `filter`        | Unwanted words and what to do about them                                         |
| `flood`         | How much chat one user may send                                                  |
| `bans`          | Where bans are kept, memory by default                                           |
| `banMode`       | Whether the filters ban the address or the name, the address by default          |
| `banOutage`     | `'admit'` or `'refuse'` logins while the ban store is down, `'admit'` by default |
| `counters`      | Where warnings and kicks are counted, memory by default                          |
| `logger`        | Hears about stores that fail                                                     |
| `buddies`       | How buddy lists behave                                                           |
| `limits`        | Caps on message length, name length, rooms and variables                         |
| `messages`      | Replacements for the texts clients are sent                                      |
| `kickDelay`     | How long a kicked user gets to read why, 1000 ms by default                      |

A room takes `name`, `maxUsers`, `maxSpectators`, `game`, `password` and `limbo`.

`filter` and `flood` each take `warnings` and `banAfter`. A user gets that many warnings, then kicks. `banAfter` is how many kicks are let off before the next one becomes a ban, and `null` means never. The flood filter lets three kicks an hour go and the words filter one.

Bans, buddy lists and the filters' warning and kick counts live in memory unless you give the zone a store. [Stores](/protocols/stores) has the contracts and a Redis example.

## Logins

The authenticator gets a `LoginAttempt` and returns a `LoginVerdict`. It can return a promise if it has to ask a database.

A Pro client sends the password as it is, or hashed with the key it got from `getRandomKey`. `attempt.matches(password)` checks the real password against either. `LoginVerdict.accept(name)` lets them in under that name, and `LoginVerdict.refuse(text)` sends the text back as the login error.

## Extension messages

The client sends every extension message with one call, `sendXtMessage`. Its last argument picks the format the message travels in, and each format has its own decorator and packet here.

```js
smartfox.sendXtMessage('game', 'move', { x: 4, y: 7 }, 'json')
```

| Last argument        | On the wire        | Decorator | Request         | Reply         |
| -------------------- | ------------------ | --------- | --------------- | ------------- |
| `'xml'`, the default | An XML object      | `@object` | `ObjectRequest` | `ObjectReply` |
| `'str'`              | A delimited string | `@raw`    | `RawRequest`    | `RawReply`    |
| `'json'`             | A JSON object      | `@json`   | `JsonRequest`   | `JsonReply`   |

The decorator takes the command, which is the second argument of the call. The message above arrives at `@json('move')`.

Every request carries the `room` it came from. `Zone.holding(session)` is the zone that session logged into, or null if it hasn't yet. From there `zone.tell` reaches a room, `zone.send` one user and `zone.announce` everyone online.

## BlueBox

BlueBox lets clients that can't open a socket talk over HTTP polling. It's a second listener that feeds the same pipeline.

```ts twoslash
declare const setup: (channel: Channel) => void
// ---cut---
import {
  HttpObjectAggregator,
  HttpServerCodec,
  ServerBootstrap,
  type Channel,
} from '@netifyjs/netify'
import { BlueBox, WebHandler } from '@netifyjs/protocol/smartfox/pro'

const bluebox = BlueBox.of({ setup })

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<HttpServerCodec>('http', new HttpServerCodec())
      .addLast<HttpObjectAggregator>('body', new HttpObjectAggregator(65_536))
      .addLast<WebHandler>('bluebox', new WebHandler({ bluebox }))
  })
  .bind({ port: 8080 })
```

`setup` is the same function the socket server uses. A BlueBox session gets the same codec and dispatcher, and your handlers can't tell the two apart.

`WebHandler` answers every other path with a 404. If the same port serves pages of your own, put those handlers in front of it.

## Tested clients

The official Java API 1.5.8 and C# API 1.2.6 have been run against it over sockets and BlueBox: logins, rooms, game seats, chat, variables, buddy lists and all three kinds of extension message.

## Stopping

Call `await zones.shutdown()` and `await bluebox.shutdown()` before the listeners close. Under a [`Cluster`](/scaling/clustering), put both in `Cluster.onStop`.

## More cores

One process is where to start. [Across cores](/protocols/scaling) covers running the same server on every core.
