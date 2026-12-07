---
title: Protocol clients
description: 'Connect to Netify protocol servers with official SmartFoxServer and Photon SDKs, with Netify clients for your own protocol, and with bots for tests and load testing.'
---

# Clients

Servers built with the package take your real game client, tests and load-test bots.

| Protocol           | Official clients            | Client in Netify                       |
| ------------------ | --------------------------- | -------------------------------------- |
| Your own           | Whatever you write          | `Bootstrap` with your protocol's codec |
| SmartFoxServer Pro | Java and C# APIs            | `SmartFoxPro.client()` codec           |
| SmartFoxServer 2X  | Java, C#, Unity, JavaScript | `SmartFox2X.client()` codec            |
| Photon             | Realtime, PUN, JavaScript   | `PhotonClient`                         |

## Your own protocol

A client runs the server's protocol in the client role on a Netify [`Bootstrap`](/guide/clients). A `PacketDispatcher` after the codec routes replies to decorated methods.

This one logs into the chat server from [Your own protocol](/protocols/custom) and prints every line it gets.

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

`Opened` fires before `connect` resolves. You can send from there or from the channel `connect` returns.

### Waiting for a reply

This handler keeps incoming packets and hands out the first one of a given class.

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

The [version in the main guide](/guide/clients#waiting-for-a-reply) adds a timeout and fails waiters when the connection closes.

## SmartFoxServer Pro

### Official clients

The Java API 1.5.8 and C# API 1.2.6 have been tested over sockets and BlueBox.

| Client setting        | Value                                                     |
| --------------------- | --------------------------------------------------------- |
| Host                  | The address the Netify server is reached on               |
| Port                  | The port your `ServerBootstrap` binds, 9339 by convention |
| Zone                  | A key from the object you give `Zones.of`                 |
| BlueBox host and port | The HTTP listener running `WebHandler`, if you have one   |

Pro has no WebSocket. A client that can't open a socket falls back to BlueBox, polling `/BlueBox/HttpBox.do`. That needs a [BlueBox listener](/protocols/smartfox-pro#bluebox).

### A bot in Netify

`SmartFoxPro.client()` is the client side of the protocol. This bot joins the first free room, sends a move as a delimited string and a score as JSON, and prints the replies.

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

Against the [SmartFoxServer Pro](/protocols/smartfox-pro#a-server) server, each bot prints its room's moves, then its own score. The bots share one protocol but each has its own dispatcher, since `Bot` holds the name.

In `RawRequest.of` and `JsonRequest.of`, the first argument is the extension name, which the server doesn't check. The second is the command your `@raw` or `@json` method listens for. A password goes third in `LoginRequest.of`, and the server checks it with `attempt.matches`.

## SmartFoxServer 2X

### Official clients

The Java API 1.8.4, C# API 1.8.5 (used by Unity) and JavaScript API have been tested over TCP, UDP, WebSocket, BlueBox and encrypted sessions.

Socket clients take these from `ConfigData` or a config file:

| Client setting           | Value                                                       |
| ------------------------ | ----------------------------------------------------------- |
| `Host`, `Port`           | The TCP listener, 9933 by convention                        |
| `Zone`                   | A key from the object you give `Zones.of`                   |
| `UdpHost`, `UdpPort`     | The datagram listener running `UdpGateway`, if you have one |
| `HttpPort`, `UseBlueBox` | The HTTP listener running `WebHandler`, for BlueBox         |

The JavaScript client, `sfs2x-api`, only speaks WebSocket. Point it at the listener running `WebSocketBridge`, with `useSSL` for TLS.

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

It opens `/BlueBox/websocket`, which is `WebSocketBridge.path`. The server side is in [WebSocket and BlueBox](/protocols/smartfox-2x#websocket-and-bluebox).

### A bot in Netify

`SmartFox2X.client()` is the client side of 2X. The login waits for the handshake, since the password is hashed with its token.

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

Against the [SmartFoxServer 2X](/protocols/smartfox-2x#a-server) server, each bot prints `score 10`. A handler that throws reaches `exceptionCaught`.

`LoginRequest.of(zone, name)` logs in without a password, as a guest if the name is empty. The bot only does TCP. Test UDP, BlueBox and encryption with an official client.

## Photon

### PhotonClient

`PhotonClient` is a Netify Photon client for tests and bots. It goes from the Name Server to the Master to the Game Server holding its room.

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

`connect` resolves once the client is logged in at the Master. `createRoom`, `joinRoom` and `joinRandomRoom` resolve once it's in the room. Your own join raises a `JoinEvent` too, which is why the loop skips Ada's.

`client.next(type)` waits for the next packet of a class. Unclaimed packets are kept, and you can wait in any order.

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

`raise` takes a `ReceiverGroup`: `OTHERS`, `ALL` or `MASTER_CLIENT`. Other players' actions arrive as packets like `JoinEvent`, `LeaveEvent`, `PropertiesChangedEvent` and `CustomEvent`.

A refused request rejects with an `OperationFailure` carrying `returnCode` and `debugMessage`. A wrong password rejects `connect` with `Password is wrong`.

`client.send(packet)` sends any other operation. A WebRPC call is `client.send(WebRpcRequest.of('score', PhotonValue.int(5)))` then `await client.next<WebRpcResponse>(WebRpcResponse)`.

### Official SDKs

Tested with the JavaScript SDK 4.4.0 over both WebSockets, and C# Realtime 4.1.8 over UDP, TCP and both WebSockets. PUN 2 connects the same way as Realtime. Fusion and Quantum need server plugins and won't work.

Realtime and PUN keep these in `AppSettings`, shown as Photon Server Settings in Unity:

| Setting         | Value                                                  |
| --------------- | ------------------------------------------------------ |
| `UseNameServer` | `true`                                                 |
| `Server`        | The host or IP of your Name Server                     |
| `Port`          | The Name Server port for the protocol, 5058 for UDP    |
| `Protocol`      | UDP, TCP, WebSocket or WebSocketSecure                 |
| `AppIdRealtime` | Any id your `applications` setting lets in             |
| `AppVersion`    | Your game version                                      |
| `FixedRegion`   | The server's region, `eu` unless you set `name.region` |

The JavaScript SDK needs `setNameServerAddress` with `ws://your-host:9093` or `wss://your-host:19093` before it connects, and the same region. Browsers connect by host name, so set `hostname` as in [Ports](/protocols/photon#ports).

## Load testing

One Bun process can run hundreds of these clients.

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

With `CREATE_IF_NOT_EXISTS` as the join mode, the first bot makes the room. Each bot raises one event and waits to hear from all ten.

::: tip
Run the bots on a different machine. On the same one they compete with the server for CPU.
:::

Start bots gradually, or you only measure logins. Check `ulimit -n` on both machines. For UDP, [raise the server's receive buffer](/protocols/photon#udp) or drops show up as latency.

## Next

- The servers these clients talk to: [SmartFoxServer Pro](/protocols/smartfox-pro), [SmartFoxServer 2X](/protocols/smartfox-2x) and [Photon](/protocols/photon)
- [Across cores](/protocols/scaling), once one core isn't enough
