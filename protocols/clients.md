---
title: Protocol clients
description: 'Connect to Netify protocol servers with official SmartFoxServer and Photon SDKs, with Netify clients for your own protocol, and with bots for tests and load testing.'
---

# Clients

Anything built with the package takes connections from your real game client, from a test that logs in and checks a reply, or from a few hundred load-test bots. This table shows what's available for each protocol.

| Protocol           | Official clients            | Client in Netify                       |
| ------------------ | --------------------------- | -------------------------------------- |
| Your own           | Whatever you write          | `Bootstrap` with your protocol's codec |
| SmartFoxServer Pro | Java and C# APIs            | `SmartFoxPro.client()` codec           |
| SmartFoxServer 2X  | Java, C#, Unity, JavaScript | `SmartFox2X.client()` codec            |
| Photon             | Realtime, PUN, JavaScript   | `PhotonClient`                         |

## Your own protocol

A client runs the server's protocol, built for the client role, on a Netify [`Bootstrap`](/guide/clients). With a `PacketDispatcher` after the codec, replies go to decorated methods in the same way requests do on the server.

Here's a client for the chat protocol from [Your own protocol](/protocols/custom). Once the connection is up it logs in, then prints every line the server sends.

```ts twoslash
import { PacketCodec, Protocol } from '@netifyjs/protocol'

declare class Login {
  public readonly name: string
  private constructor()
  public static of(name: string): Login
}
declare class Chat {
  public readonly text: string
  private constructor()
  public static of(text: string): Chat
}
declare class ChatCodec extends PacketCodec<object> {
  public constructor(protocol: ChatProtocol)
  protected decode(): void
}
declare class ChatProtocol extends Protocol {
  public constructor(role: 'server' | 'client')
  public codec(): ChatCodec
  public encode(packet: unknown): Uint8Array | null
}
// ---cut---
import { Bootstrap, type Channel } from '@netifyjs/netify'
import {
  Opened,
  PacketDispatcher,
  type Session,
  on,
  when,
} from '@netifyjs/protocol'

class Chatter {
  @when<Opened>(Opened)
  public opened(session: Session): void {
    session.send(Login.of('ada'))
  }

  @on<Chat>(Chat)
  public chat(session: Session, packet: Chat): void {
    console.log(packet.text)
  }
}

const protocol = new ChatProtocol('client')
const dispatcher = PacketDispatcher.of().add<Chatter>(new Chatter())

const channel = await new Bootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline
      .addLast<ChatCodec>('chat', protocol.codec())
      .addLast<PacketDispatcher>('chatter', dispatcher)
  })
  .connect({ hostname: '127.0.0.1', port: 7000 })

channel.writeAndFlush(Chat.of('hello everyone'))
```

On a client, `Opened` fires when the connection comes up, before `connect` resolves. You can send from there or from the channel `connect` hands back.

### Waiting for a reply

A test usually sends something and then waits for one particular answer, whatever else arrives in between. A small handler can keep incoming packets and hand out the first one of a given class.

```ts twoslash
import { PacketCodec, Protocol, type PacketType } from '@netifyjs/protocol'

declare class Login {
  public readonly name: string
  private constructor()
  public static of(name: string): Login
}
declare class Chat {
  public readonly text: string
  private constructor()
  public static of(text: string): Chat
}
declare class ChatCodec extends PacketCodec<object> {
  public constructor(protocol: ChatProtocol)
  protected decode(): void
}
declare class ChatProtocol extends Protocol {
  public constructor(role: 'server' | 'client')
  public codec(): ChatCodec
  public encode(packet: unknown): Uint8Array | null
}
// ---cut---
import {
  Bootstrap,
  InboundHandlerAdapter,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Keeps packets until someone asks for them
 * @class
 */
class Inbox extends InboundHandlerAdapter {
  /**
   * What arrived and wasn't asked for yet
   */
  private readonly packets: object[]

  /**
   * Wakes whoever is waiting
   */
  private wake: () => void

  /**
   * Starts empty
   */
  public constructor() {
    super()

    this.packets = []
    this.wake = (): void => undefined
  }

  /**
   * Keeps one packet
   * @param context the connection
   * @param message what arrived
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (typeof message !== 'object' || message === null) return

    this.packets.push(message)
    this.wake()
  }

  /**
   * The oldest packet of a class, waiting for one if needed
   * @param type packet class to wait for
   */
  public async next<P>(type: PacketType<P>): Promise<P> {
    for (;;) {
      const index = this.packets.findIndex(
        (packet: object): boolean => packet.constructor === type,
      )
      if (index !== -1) return this.packets.splice(index, 1)[0] as P

      const arrived = Promise.withResolvers<void>()
      this.wake = arrived.resolve
      await arrived.promise
    }
  }
}

const protocol = new ChatProtocol('client')
const inbox = new Inbox()

const channel = await new Bootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline
      .addLast<ChatCodec>('chat', protocol.codec())
      .addLast<Inbox>('inbox', inbox)
  })
  .connect({ hostname: '127.0.0.1', port: 7000 })

channel.writeAndFlush(Login.of('ada'))
channel.writeAndFlush(Chat.of('ping'))

const echo = await inbox.next<Chat>(Chat)
```

In a real test you'd also want a timeout, and anything still waiting should fail if the connection closes. The [version in the main guide](/guide/clients#waiting-for-a-reply) does both.

## SmartFoxServer Pro

### Official clients

The official SmartFoxServer Pro Java API 1.5.8 and C# API 1.2.6 have both been tested against Netify, over sockets and over BlueBox. The tests went through logins, rooms, game seats, chat, room and user variables, buddy lists and all three kinds of extension message.

Set the client up as you would for SmartFoxServer Pro:

| Client setting        | Value                                                     |
| --------------------- | --------------------------------------------------------- |
| Host                  | The address the Netify server is reached on               |
| Port                  | The port your `ServerBootstrap` binds, 9339 by convention |
| Zone                  | A key from the object you give `Zones.of`                 |
| BlueBox host and port | The HTTP listener running `WebHandler`, if you have one   |

Pro has no WebSocket transport. A client that can't open a raw socket (behind a strict HTTP proxy, for example) falls back to BlueBox, which polls over HTTP at `/BlueBox/HttpBox.do`. You'll need a [BlueBox listener](/protocols/smartfox-pro#bluebox) on the server for that.

### A bot in Netify

`SmartFoxPro.client()` builds the protocol for the client side. It reads what the server sends and writes what a client sends, and with it a Netify `Bootstrap` can log in and play like a real client in tests and load tests. This bot joins the first free room, sends a move as a delimited string and a score as JSON, and prints whatever comes back.

```ts twoslash
import { Bootstrap, type Channel } from '@netifyjs/netify'
import {
  Opened,
  PacketDispatcher,
  type Session,
  on,
  when,
} from '@netifyjs/protocol'
import {
  AutoJoinRequest,
  JoinAccepted,
  JsonReply,
  JsonRequest,
  LoginAccepted,
  LoginRequest,
  RawReply,
  RawRequest,
  SmartFoxPro,
  type SmartFoxProCodec,
} from '@netifyjs/protocol/smartfox/pro'

class Bot {
  private readonly name: string

  public constructor(name: string) {
    this.name = name
  }

  @when<Opened>(Opened)
  public opened(session: Session): void {
    session.send(LoginRequest.of('game', this.name))
  }

  @on<LoginAccepted>(LoginAccepted)
  public loggedIn(session: Session): void {
    session.send(AutoJoinRequest.of())
  }

  @on<JoinAccepted>(JoinAccepted)
  public joined(session: Session, packet: JoinAccepted): void {
    session.send(RawRequest.of('game', 'move', packet.room, ['4', '7']))
    session.send(JsonRequest.of('game', 'score', packet.room, { points: 10 }))
  }

  @on<RawReply>(RawReply)
  public raw(session: Session, packet: RawReply): void {
    console.log(this.name, packet.values)
  }

  @on<JsonReply>(JsonReply)
  public json(session: Session, packet: JsonReply): void {
    console.log(this.name, packet.data)
  }
}

const smartfox = SmartFoxPro.client()

for (const name of ['ada', 'bob']) {
  const dispatcher = PacketDispatcher.of().add<Bot>(new Bot(name))

  await new Bootstrap()
    .handler((channel: Channel): void => {
      channel.pipeline
        .addLast<SmartFoxProCodec>('smartfox', smartfox.codec())
        .addLast<PacketDispatcher>('bot', dispatcher)
    })
    .connect({ hostname: '127.0.0.1', port: 9339 })
}
```

Against the server from the [SmartFoxServer Pro](/protocols/smartfox-pro#a-server) guide, each bot prints the moves of everyone in its room, then its own score. All the bots share one protocol object. They each get their own dispatcher, though, since the `Bot` instance holds the bot's name.

The first argument of `RawRequest.of` and `JsonRequest.of` is the extension name, which your server doesn't check. The second is the command your `@raw` or `@json` method listens for. To log in with a password, pass it as the third argument of `LoginRequest.of`, and the server checks it with `attempt.matches`.

## SmartFoxServer 2X

### Official clients

The official SmartFoxServer 2X Java API 1.8.4, C# API 1.8.5 (the one Unity uses) and JavaScript API have been tested against Netify. Between them they cover TCP, UDP, WebSocket, BlueBox and encrypted sessions.

Socket clients take their settings from a `ConfigData` object or a config file:

| Client setting           | Value                                                       |
| ------------------------ | ----------------------------------------------------------- |
| `Host`, `Port`           | The TCP listener, 9933 by convention                        |
| `Zone`                   | A key from the object you give `Zones.of`                   |
| `UdpHost`, `UdpPort`     | The datagram listener running `UdpGateway`, if you have one |
| `HttpPort`, `UseBlueBox` | The HTTP listener running `WebHandler`, for BlueBox         |

The JavaScript client (`sfs2x-api` on npm, and the one browsers use) only speaks WebSocket. Give it the zone and the host and port of the HTTP listener running `WebSocketBridge`. Set `useSSL` if that listener uses TLS.

```js
import * as SFS2X from 'sfs2x-api'

const sfs = new SFS2X.SmartFox({
  host: 'game.example.com',
  port: 8080,
  zone: 'game',
  useSSL: false,
})

sfs.connect()
```

The client opens `/BlueBox/websocket` on that port, which is where `WebSocketBridge.path` points. For the server side, see [WebSocket and BlueBox](/protocols/smartfox-2x#websocket-and-bluebox).

### A bot in Netify

`SmartFox2X.client()` is the client side of the 2X protocol. A 2X client starts with a handshake and hashes the password with the token in the server's answer, which is why the login waits for it.

```ts twoslash
import { Bootstrap, type Channel } from '@netifyjs/netify'
import {
  Opened,
  PacketDispatcher,
  type Session,
  on,
  when,
} from '@netifyjs/protocol'
import {
  ExtensionRequest,
  ExtensionResponse,
  HandshakeRequest,
  HandshakeResponse,
  JoinRoomRequest,
  JoinRoomResponse,
  LoginRequest,
  LoginResponse,
  SfsObject,
  SmartFox2X,
  type SmartFox2XCodec,
} from '@netifyjs/protocol/smartfox/x2'

class Bot {
  private readonly name: string

  public constructor(name: string) {
    this.name = name
  }

  @when<Opened>(Opened)
  public opened(session: Session): void {
    session.send(HandshakeRequest.of('1.8.0', 'netify-bot'))
  }

  @on<HandshakeResponse>(HandshakeResponse)
  public shaken(session: Session, packet: HandshakeResponse): void {
    session.send(LoginRequest.hashed('game', this.name, 'secret', packet.token))
  }

  @on<LoginResponse>(LoginResponse)
  public loggedIn(session: Session, packet: LoginResponse): void {
    if (packet.error !== null) throw new Error('Login failed')

    session.send(JoinRoomRequest.of(null, 'Lobby'))
  }

  @on<JoinRoomResponse>(JoinRoomResponse)
  public joined(session: Session, packet: JoinRoomResponse): void {
    const room = packet.room
    if (room === null) return

    const points = SfsObject.of().putInt('points', 10)
    session.send(ExtensionRequest.of('score', points, room.id))
  }

  @on<ExtensionResponse>(ExtensionResponse)
  public reply(session: Session, packet: ExtensionResponse): void {
    console.log(this.name, packet.command, packet.params.getInt('total'))
  }
}

const smartfox = SmartFox2X.client()

for (const name of ['ada', 'bob']) {
  const dispatcher = PacketDispatcher.of().add<Bot>(new Bot(name))

  await new Bootstrap()
    .handler((channel: Channel): void => {
      channel.pipeline
        .addLast<SmartFox2XCodec>('smartfox', smartfox.codec())
        .addLast<PacketDispatcher>('bot', dispatcher)
    })
    .connect({ hostname: '127.0.0.1', port: 9933 })
}
```

Run against the server in the [SmartFoxServer 2X](/protocols/smartfox-2x#a-server) guide, each bot prints `score 10`. If a handler throws, the error goes to `exceptionCaught` and a test can pick it up there.

`LoginRequest.of(zone, name)` logs in without a password (as a guest if the name is empty). The bot only does TCP. Test UDP, BlueBox and encrypted sessions with an official client.

## Photon

### PhotonClient

`PhotonClient` is a Photon client written on Netify, mainly for tests and bots. Like a Photon SDK it logs in at the Name Server, moves to the Master for lobbies and matchmaking, then goes on to whichever Game Server holds the room it asked for.

```ts twoslash
import {
  CustomAuthentication,
  CustomAuthenticationType,
  CustomEvent,
  GameProperty,
  JoinEvent,
  PhotonClient,
  PhotonHashtable,
  PhotonValue,
  RoomOptions,
} from '@netifyjs/protocol/photon'

const login = (userId: string): Promise<PhotonClient> =>
  PhotonClient.of({
    hostname: '127.0.0.1',
    port: 5058,
    transport: 'udp',
    application: 'my-game',
    version: '1.0',
    userId,
    authentication: CustomAuthentication.of(
      CustomAuthenticationType.CUSTOM,
      'password=secret',
    ),
  }).connect()

const ada = await login('ada')
await ada.joinLobby()

const fourPlayers = PhotonHashtable.of().set(
  PhotonValue.byte(GameProperty.MAX_PLAYERS),
  PhotonValue.byte(4),
)
await ada.createRoom('arena', RoomOptions.of(fourPlayers))

const bob = await login('bob')
await bob.joinRoom('arena')

let arrival = await ada.next<JoinEvent>(JoinEvent)
while (arrival.actorNumber === ada.actorNumber) {
  arrival = await ada.next<JoinEvent>(JoinEvent)
}

bob.raise(1, PhotonValue.string('hello'))

const event = await ada.next<CustomEvent>(CustomEvent)
console.log(event.sender, event.data?.text())

await bob.disconnect()
await ada.disconnect()
```

`connect` resolves once the client is logged in at the Master. `createRoom`, `joinRoom` and `joinRandomRoom` then go through the Master to the right Game Server and resolve when the client is inside. Your own join raises a `JoinEvent` too, and the loop skips the one with Ada's actor number for that reason.

`client.next(type)` waits for the next packet of a class from the server the client is on. Packets nobody has asked for yet are kept, and a test can wait for things in any order.

### Options

| Option           | What it does                                                 |
| ---------------- | ------------------------------------------------------------ |
| `hostname`       | Name Server host                                             |
| `port`           | Name Server port for the chosen transport                    |
| `transport`      | `'udp'`, `'tcp'`, `'webSocket'` or `'secureWebSocket'`       |
| `application`    | App id the server checks against `applications`              |
| `version`        | Version of your game                                         |
| `userId`         | Who's playing, the server makes one up if it's left out      |
| `region`         | Region asked for, `'eu'` by default                          |
| `authentication` | Custom authentication values, none by default                |
| `protocol`       | Serialisation, GpBinary 1.8 by default                       |
| `once`           | Logs in with `AuthOnce`, off by default                      |
| `encrypt`        | Encrypts logins, on by default except with the JSON protocol |
| `insecure`       | Accepts a self-signed certificate for secure WebSocket       |
| `udp`            | Timing and limits of reliable UDP                            |

### In a room

| Method                         | What it does                                                   |
| ------------------------------ | -------------------------------------------------------------- |
| `joinLobby(lobby)`             | Joins a lobby on the Master, the default one if you pass none  |
| `createRoom(name, options)`    | Creates a room and enters it, a made-up name if `name` is null |
| `joinRoom(name)`               | Enters a room by name                                          |
| `joinRandomRoom(filter)`       | Enters any open room whose properties match the filter         |
| `rejoinRoom(name)`             | Takes back the seat a dropped connection left                  |
| `raise(code, data, receivers)` | Raises an event, to the other players by default               |
| `setRoomProperties(table)`     | Changes room properties                                        |
| `setPlayerProperties(table)`   | Changes the client's own properties                            |
| `leaveRoom(inactive)`          | Leaves and goes back to the Master                             |
| `drop()`                       | Cuts the connection the way a lost network does                |
| `reconnect()`                  | Goes back to the Master on the token the client holds          |
| `disconnect()`                 | Says goodbye to the current server                             |

The third argument to `raise` is a `ReceiverGroup`: `OTHERS`, `ALL` or `MASTER_CLIENT`. What other players do reaches you as packets you can wait for, like `JoinEvent`, `LeaveEvent`, `PropertiesChangedEvent` and `CustomEvent`.

If the server turns a request down, the promise rejects with an `OperationFailure` carrying Photon's `returnCode` and the server's `debugMessage`. A wrong password at login rejects `connect` with the message `Password is wrong`, for example.

`client.send(packet)` sends any operation to the current server, for whatever the methods don't cover. A WebRPC call is `client.send(WebRpcRequest.of('score', PhotonValue.int(5)))` followed by `await client.next<WebRpcResponse>(WebRpcResponse)`.

### Official SDKs

The server has been tested with the official JavaScript SDK 4.4.0 over WebSocket and secure WebSocket, and with the C# Realtime library 4.1.8 over UDP, TCP and both kinds of WebSocket. PUN 2 sits on top of Realtime and connects the same way. Fusion and Quantum won't work, because they need server plugins this package doesn't have.

In Realtime and PUN, the connection settings live in `AppSettings`, which PUN shows as Photon Server Settings in the Unity editor:

| Setting         | Value                                                  |
| --------------- | ------------------------------------------------------ |
| `UseNameServer` | `true`                                                 |
| `Server`        | The host or IP of your Name Server                     |
| `Port`          | The Name Server port for the protocol, 5058 for UDP    |
| `Protocol`      | UDP, TCP, WebSocket or WebSocketSecure                 |
| `AppIdRealtime` | Any id your `applications` setting lets in             |
| `AppVersion`    | Your game version                                      |
| `FixedRegion`   | The server's region, `eu` unless you set `name.region` |

The JavaScript SDK wants the Name Server as a WebSocket address. Before it connects, call `setNameServerAddress` with `ws://your-host:9093` (or `wss://your-host:19093` for secure WebSocket), and connect to the same region. Browsers connect by host name, so the server needs `hostname` set as described under [Ports](/protocols/photon#ports).

## Load testing

The Netify clients above are cheap, and one Bun process can run hundreds of them. Most of a load test is a loop that starts bots at a steady pace and measures something.

```ts twoslash
import {
  CustomEvent,
  JoinMode,
  PhotonClient,
  PhotonValue,
  ReceiverGroup,
} from '@netifyjs/protocol/photon'

const bots: PhotonClient[] = []

for (let index = 0; index < 200; index++) {
  const bot = await PhotonClient.of({
    hostname: '127.0.0.1',
    port: 5058,
    transport: 'udp',
    application: 'my-game',
    version: '1.0',
    userId: `bot-${String(index)}`,
  }).connect()

  await bot.joinRoom(
    `room-${String(index % 20)}`,
    null,
    JoinMode.CREATE_IF_NOT_EXISTS,
  )
  bots.push(bot)
}

const started = performance.now()
for (const bot of bots) {
  bot.raise(1, PhotonValue.int(bot.actorNumber), ReceiverGroup.ALL)
}

for (const bot of bots) {
  for (let heard = 0; heard < 10; heard++) {
    await bot.next<CustomEvent>(CustomEvent)
  }
}

console.log(`${(performance.now() - started).toFixed(1)} ms for every event`)

for (const bot of bots) {
  await bot.disconnect()
}
```

The third argument to `joinRoom` is the join mode. With `CREATE_IF_NOT_EXISTS` the first bot to arrive makes the room. Each bot then raises one event to its whole room and waits until it's heard from all ten bots in it.

::: tip
If you can, run the bots on a different machine from the server. On the same machine they compete with it for CPU and make it look slower than it is.
:::

Start bots gradually. A few hundred logins at once only measures the login path. Every bot holds a socket, which makes `ulimit -n` worth checking on both machines. For UDP, [raise the server's receive buffer](/protocols/photon#udp) or dropped datagrams will show up as latency.

## Next

- The servers these clients talk to: [SmartFoxServer Pro](/protocols/smartfox-pro), [SmartFoxServer 2X](/protocols/smartfox-2x) and [Photon](/protocols/photon)
- [Across cores](/protocols/scaling), once one core isn't enough
