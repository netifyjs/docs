---
title: SmartFoxServer 2X on Netify
description: 'Run SmartFoxServer 2X clients against a Netify server over TCP, UDP, WebSocket and BlueBox. Zones, rooms, MMO rooms, buddy lists and extensions in TypeScript.'
---

# SmartFoxServer 2X

`@netifyjs/protocol/smartfox/x2` speaks the SmartFoxServer 2X binary protocol and does the server's side of it. That covers the handshake, logins, rooms and room groups, room and user variables, game rooms, MMO rooms with an area of interest, invitations, room and user searches, buddy lists, moderation, the words and flood filters, reconnection, and encrypted sessions. Clients connect over TCP, UDP, WebSocket or BlueBox.

Your clients keep the SFS2X API they use now. Your extensions become TypeScript classes.

## What maps to what

| SmartFoxServer 2X                | Netify                                     |
| -------------------------------- | ------------------------------------------ |
| A `.zone.xml` file               | An entry in the object you give `Zones.of` |
| Static rooms in the zone         | `rooms`                                    |
| A `USER_LOGIN` event handler     | `authenticator`                            |
| `addRequestHandler('move', ...)` | `@extension('move')`                       |
| `SFSObject` and `SFSArray`       | `SfsObject` and `SfsArray`                 |
| `send(cmd, params, users)`       | `ExtensionResponse.of`, then a write       |
| `send(cmd, params, users, true)` | `udp.send(channel, packet)`                |
| The WebSocket endpoint           | `WebSocketBridge`                          |
| BlueBox                          | `BlueBox` and `WebHandler`                 |

## A server

```ts twoslash
import {
  DatagramBootstrap,
  ServerBootstrap,
  type Channel,
} from '@netifyjs/netify'
import { PacketDispatcher, type Session } from '@netifyjs/protocol'
import {
  type ExtensionRequest,
  ExtensionResponse,
  type LoginAttempt,
  LoginVerdict,
  type Member,
  Privilege,
  SmartFox2X,
  type SmartFox2XCodec,
  UdpGateway,
  Zones,
  extension,
} from '@netifyjs/protocol/smartfox/x2'

const smartfox = SmartFox2X.server()
const dispatcher = PacketDispatcher.of<Member>()

/**
 * Builds a client's pipeline
 * @param channel the new connection
 */
const setup = (channel: Channel): void => {
  channel.pipeline
    .addLast<SmartFox2XCodec>('smartfox', smartfox.codec())
    .addLast<PacketDispatcher<Member>>('game', dispatcher)
}

const zones = Zones.of(
  smartfox,
  {
    game: {
      rooms: [
        { name: 'Lobby', maxUsers: 100 },
        { name: 'Arena', groupId: 'games', maxUsers: 2, game: true },
      ],
      groups: ['default', 'games'],
      /**
       * Lets guests in, and members with the right password
       * @param attempt the login
       */
      authenticator: (attempt: LoginAttempt): LoginVerdict =>
        attempt.password === ''
          ? LoginVerdict.accept()
          : attempt.matches('secret')
            ? LoginVerdict.accept(attempt.name, Privilege.STANDARD)
            : LoginVerdict.refuse(3, [attempt.name]),
    },
  },
  { setup },
)

const udp = new UdpGateway(smartfox, zones, {})

/**
 * Answers the game's own commands
 * @class
 */
class MoveExtension {
  /**
   * Tells the room where a user went
   * @param session who moved
   * @param packet their move
   */
  @extension('move')
  public move(session: Session<Member>, packet: ExtensionRequest): void {
    const member = session.user
    if (member === null) return

    const hall = zones.zoneOf(member).hall(packet.room)
    if (hall?.members.has(member.id) !== true) return

    const moved = ExtensionResponse.of(
      'move',
      packet.params.putInt('id', member.id),
      packet.room,
    )

    for (const other of hall.members.values()) {
      if (other.channel !== null) udp.send(other.channel, moved)
    }
  }
}

zones.serve(dispatcher).add<MoveExtension>(new MoveExtension())

await new ServerBootstrap().childHandler(setup).bind({ port: 9933 })
await new DatagramBootstrap().handler<UdpGateway>(udp).bind({ port: 9933 })
```

`zones.serve(dispatcher)` adds the handlers for every system request. A client can connect, log into `game`, join `Lobby` and chat before you've written any extension.

## Zones

Each key in the config is a zone, and everything in it is optional.

| Option                | Default   | What it does                                                     |
| --------------------- | --------- | ---------------------------------------------------------------- |
| `maxUsers`            | `1000`    | Most users online at once                                        |
| `maxRooms`            | `500`     | Most rooms at once                                               |
| `guests`              | `true`    | Gives a login with no name a guest name                          |
| `forceLogout`         | `true`    | A second login under a name throws out the first                 |
| `authenticator`       | Anyone    | Checks every login                                               |
| `reconnectionSeconds` | `0`       | Time a dropped user gets to reconnect                            |
| `maxUserIdle`         | `300`     | Seconds a user may stay silent                                   |
| `maxRoomsPerUser`     | `5`       | Rooms one user may make per session                              |
| `maxJoinedRooms`      | `10`      | Rooms one user may be in at once                                 |
| `maxUserVariables`    | `5`       | Variables one user may hold                                      |
| `maxRoomVariables`    | `5`       | Variables one room may hold                                      |
| `groups`              | None      | Every group clients may subscribe to                             |
| `defaultGroups`       | None      | Groups a user is subscribed to at login                          |
| `rooms`               | None      | Rooms that exist from the start                                  |
| `privileges`          | Built in  | What each kind of user may do                                    |
| `words`               | Off       | Words nobody gets to say                                         |
| `flood`               | Off       | Request rate limits                                              |
| `buddies`             | Off       | Buddy lists                                                      |
| `bans`                | Memory    | Where bans are kept                                              |
| `banOutage`           | `'admit'` | Whether logins get in or are refused while the ban store is down |
| `counters`            | Memory    | Where warnings, kicks and flood attempts are counted             |
| `logger`              | None      | Hears about stores that fail                                     |

The rest, like room name lengths and `userCountInterval`, are on the `ZoneConfig` type. [Stores](/protocols/stores) covers `bans`, `buddies.store` and `counters`.

The flood filter drops requests over a limit and bans after five dropped ones. `maxFloodingAttempts`, `banMinutes`, `banMode` and `maxUnknownReqRate` change that.

An MMO room is a room with an `mmo` block:

```ts twoslash
import { type RoomConfig, Vec3D } from '@netifyjs/protocol/smartfox/x2'

const world: RoomConfig =
  // ---cut---
  {
    name: 'World',
    maxUsers: 1000,
    mmo: { defaultAOI: Vec3D.ints(200, 200) },
  }
```

Users in it only hear about each other inside that area, and `SetUserPosition` moves them.

## Logins

The authenticator gets a `LoginAttempt` and returns a `LoginVerdict`, or a promise of one.

2X clients send a hash of the password and the session token. `attempt.matches(password)` hashes the real password the same way and compares. `LoginVerdict.accept()` lets them in as they asked. `LoginVerdict.accept(name, privilege)` sets the name and privilege. `LoginVerdict.refuse(code, parameters)` sends a SmartFox error code back, and the client fills the parameters into its own error text.

## Extensions

`@extension('move')` handles `ExtensionRequest`s with that command. The request has the `params` the client sent, the `room` it was aimed at (`-1` for the zone) and whether it came in as a datagram.

Reply with `ExtensionResponse.of(command, params, room)`. `session.send` writes it to one user. For a room, loop over `hall.members` like the example does.

## UDP

`UdpGateway` is a datagram handler. Bind it on the port the client's `initUDP` call points at. Extension requests sent with `useUDP` arrive at the same `@extension` methods with `packet.udp` set.

`udp.send(channel, packet)` sends a datagram to the user logged in on that channel. If they haven't set UDP up, it goes over their connection.

Every client's datagrams land on that one socket. For more than a few hundred busy clients, pass `receiveBufferSize` to `bind`, as [Before you ship](/transports/udp#before-you-ship) describes.

## WebSocket and BlueBox

The JavaScript client connects over WebSocket, and clients behind HTTP proxies fall back to BlueBox. Both come in on one HTTP listener and end up in the same pipeline as socket clients.

```ts twoslash
import { type Zones } from '@netifyjs/protocol/smartfox/x2'

declare const setup: (channel: Channel) => void
declare const zones: Zones
// ---cut---
import {
  HttpObjectAggregator,
  HttpServerCodec,
  ServerBootstrap,
  WebSocketServerProtocolHandler,
  type Channel,
} from '@netifyjs/netify'
import {
  BlueBox,
  WebHandler,
  WebSocketBridge,
} from '@netifyjs/protocol/smartfox/x2'

const bluebox = BlueBox.of({ setup })

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<HttpServerCodec>('http', new HttpServerCodec())
      .addLast<HttpObjectAggregator>('body', new HttpObjectAggregator(65_536))
      .addLast<WebHandler>('web', new WebHandler({ bluebox, sessions: zones }))
      .addLast<WebSocketServerProtocolHandler>(
        'websocket',
        new WebSocketServerProtocolHandler(WebSocketBridge.path),
      )
      .addLast<WebSocketBridge>('bridge', new WebSocketBridge(setup))
  })
  .bind({ port: 8080 })
```

`WebHandler` answers BlueBox polls and the key exchange for encrypted sessions. Everything else carries on to the WebSocket upgrade. `WebSocketBridge.path` is `/BlueBox/websocket`, where the official client looks. Any other path gets a 404 from the bridge.

## Tested clients

The official Java API 1.8.4, C# API 1.8.5 and JavaScript API have been run against it. Between them they cover TCP, UDP, WebSocket, BlueBox and encrypted sessions.

A compressed request can unpack to more than the frame limit. `SmartFox2X.server({ maxInflatedSize })` caps that, at 1 MiB by default.

## Stopping

Call `await bluebox.shutdown()` and `await zones.shutdown()` before the listeners close. Under a [`Cluster`](/scaling/clustering), put both in `Cluster.onStop`.

## More cores

One process is where to start. [Across cores](/protocols/scaling) covers running the same server on every core.
