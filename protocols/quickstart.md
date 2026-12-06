---
title: Protocols quick start
description: 'Get a server running with your own protocol, SmartFoxServer Pro, SmartFoxServer 2X or Photon, and connect a client to it in a few minutes.'
---

# Quick start

Pick the protocol your game speaks, copy its server into a file and run it with Bun, then connect a client. You don't need to read the sections in order.

## Install

```sh
bun add @netifyjs/netify @netifyjs/protocol
```

The package is TypeScript source and uses standard decorators. Take the [TypeScript settings](/guide/installation#typescript-settings) from the main guide and make sure `experimentalDecorators` is off.

## Your own protocol

About the smallest protocol you can build with the package is one JSON object per line. Each line carries a `route`, which picks the method that handles it, and some `data`. The classes are the same ones the ready-made protocols use.

```ts twoslash
import {
  type ByteBuf,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'
import {
  PacketCodec,
  PacketDispatcher,
  Protocol,
  type Session,
  keyed,
} from '@netifyjs/protocol'

class Command {
  public readonly route: string
  public readonly data: unknown

  private constructor(route: string, data: unknown) {
    this.route = route
    this.data = data
  }

  public static of(route: string, data: unknown = null): Command {
    return new Command(route, data)
  }
}

class LineProtocol extends Protocol {
  public constructor() {
    super('server')
  }

  public codec(): LineCodec {
    return new LineCodec(this)
  }

  public encode(packet: unknown): Uint8Array | null {
    if (!(packet instanceof Command)) return null

    const line = JSON.stringify({ route: packet.route, data: packet.data })
    return new TextEncoder().encode(`${line}\n`)
  }
}

class LineCodec extends PacketCodec<Command> {
  public constructor(protocol: LineProtocol) {
    super(protocol, { maxCumulation: 64 * 1024 })
  }

  protected override decode(
    context: HandlerContext,
    input: ByteBuf,
    out: Command[],
  ): void {
    for (;;) {
      const end = input.indexOf(10)
      if (end === -1) return

      const start = input.readerIndex
      const line = input.readString(end - start)
      input.skipBytes(1)

      const parsed: unknown = JSON.parse(line)
      if (typeof parsed !== 'object' || parsed === null) {
        throw new Error('Line is not an object')
      }

      const { route, data } = parsed as { route?: unknown; data?: unknown }
      if (typeof route !== 'string') throw new Error('Route is missing')

      this.push(out, Command.of(route, data), start)
    }
  }
}

class Greeter {
  @keyed<Command>(Command, 'hello')
  public hello(session: Session, packet: Command): void {
    session.send(Command.of('welcome', `Hello, ${String(packet.data)}`))
  }
}

const protocol = new LineProtocol()
const dispatcher = PacketDispatcher.of().add<Greeter>(new Greeter())

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineCodec>('lines', protocol.codec())
      .addLast<PacketDispatcher>('game', dispatcher)
  })
  .bind({ port: 7000 })
```

The codec waits for a newline, then turns the line into a `Command` and passes it along. While it waits it buffers at most `maxCumulation` bytes, and a client that never sends a newline can't fill up memory. `@keyed` sends each command to its own method by looking at the `route` field.

Any TCP tool works as a client. Run the server, then type a line into `nc`:

```sh
nc 127.0.0.1 7000
{"route":"hello","data":"Ada"}
```

The server answers with `{"route":"welcome","data":"Hello, Ada"}`. For a binary protocol built step by step, see [Your own protocol](/protocols/custom). There's also a [Netify client](/protocols/clients#your-own-protocol) for it.

## SmartFoxServer Pro

Here the server has one zone called `game` with a chat room in it. It also answers a `hello` extension message sent as a delimited string.

```ts twoslash
import { ServerBootstrap, type Channel } from '@netifyjs/netify'
import { PacketDispatcher, type Session } from '@netifyjs/protocol'
import {
  RawReply,
  type RawRequest,
  SmartFoxPro,
  type SmartFoxProCodec,
  type User,
  Zones,
  raw,
} from '@netifyjs/protocol/smartfox/pro'

class HelloExtension {
  @raw('hello')
  public hello(session: Session<User>, packet: RawRequest): void {
    session.send(RawReply.of(['hello', String(packet.room), 'Welcome']))
  }
}

const smartfox = SmartFoxPro.server()
const dispatcher = PacketDispatcher.of<User>()

const setup = (channel: Channel): void => {
  channel.pipeline
    .addLast<SmartFoxProCodec>('smartfox', smartfox.codec())
    .addLast<PacketDispatcher<User>>('game', dispatcher)
}

const zones = Zones.of(
  smartfox,
  { game: { rooms: [{ name: 'Lobby', maxUsers: 50 }] } },
  { setup },
)

zones.serve(dispatcher).add<HelloExtension>(new HelloExtension())

await new ServerBootstrap().childHandler(setup).bind({ port: 9339 })
```

`zones.serve` registers everything a SmartFox client expects from the server, like logins, room lists, joins and chat. Your extension goes on the same dispatcher afterwards.

An official SmartFoxServer Pro client connects as if this were the real server. Point it at this machine on port 9339 and log into the zone `game`. From Bun, Netify can play the client with the same codec in its client role:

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
  LoginAccepted,
  LoginRequest,
  RawReply,
  RawRequest,
  SmartFoxPro,
  type SmartFoxProCodec,
} from '@netifyjs/protocol/smartfox/pro'

class Hello {
  @when<Opened>(Opened)
  public opened(session: Session): void {
    session.send(LoginRequest.of('game', 'ada'))
  }

  @on<LoginAccepted>(LoginAccepted)
  public loggedIn(session: Session): void {
    session.send(RawRequest.of('game', 'hello', -1, []))
  }

  @on<RawReply>(RawReply)
  public reply(session: Session, packet: RawReply): void {
    console.log(packet.values)
    void session.close()
  }
}

const smartfox = SmartFoxPro.client()
const dispatcher = PacketDispatcher.of().add<Hello>(new Hello())

await new Bootstrap()
  .handler((channel: Channel): void => {
    channel.pipeline
      .addLast<SmartFoxProCodec>('smartfox', smartfox.codec())
      .addLast<PacketDispatcher>('bot', dispatcher)
  })
  .connect({ hostname: '127.0.0.1', port: 9339 })
```

It prints `[ "hello", "-1", "Welcome" ]`. Rooms, logins and extensions are in the [SmartFoxServer Pro](/protocols/smartfox-pro) guide.

## SmartFoxServer 2X

The 2X JavaScript client connects over WebSocket, so this server listens twice. Socket clients (Unity, Java, C# and so on) use 9933 and WebSocket uses 8080.

```ts twoslash
import {
  HttpObjectAggregator,
  HttpServerCodec,
  ServerBootstrap,
  WebSocketServerProtocolHandler,
  type Channel,
} from '@netifyjs/netify'
import { PacketDispatcher, type Session } from '@netifyjs/protocol'
import {
  type ExtensionRequest,
  ExtensionResponse,
  type Member,
  SmartFox2X,
  type SmartFox2XCodec,
  WebSocketBridge,
  Zones,
  extension,
} from '@netifyjs/protocol/smartfox/x2'

class EchoExtension {
  @extension('echo')
  public echo(session: Session<Member>, packet: ExtensionRequest): void {
    session.send(ExtensionResponse.of('echo', packet.params, packet.room))
  }
}

const smartfox = SmartFox2X.server()
const dispatcher = PacketDispatcher.of<Member>()

const setup = (channel: Channel): void => {
  channel.pipeline
    .addLast<SmartFox2XCodec>('smartfox', smartfox.codec())
    .addLast<PacketDispatcher<Member>>('game', dispatcher)
}

const zones = Zones.of(
  smartfox,
  { game: { rooms: [{ name: 'Lobby' }] } },
  { setup },
)

zones.serve(dispatcher).add<EchoExtension>(new EchoExtension())

await new ServerBootstrap().childHandler(setup).bind({ port: 9933 })

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<HttpServerCodec>('http', new HttpServerCodec())
      .addLast<HttpObjectAggregator>('body', new HttpObjectAggregator(65_536))
      .addLast<WebSocketServerProtocolHandler>(
        'websocket',
        new WebSocketServerProtocolHandler(WebSocketBridge.path),
      )
      .addLast<WebSocketBridge>('bridge', new WebSocketBridge(setup))
  })
  .bind({ port: 8080 })
```

Both listeners build the same pipeline with `setup`, and a WebSocket player can share a room with a socket player. The upgrade happens at `/BlueBox/websocket`, where the official client looks for it.

The official JavaScript client is on npm as `sfs2x-api`, and it runs under Bun as well as in a browser:

```js
import * as SFS2X from 'sfs2x-api'

const sfs = new SFS2X.SmartFox({ host: '127.0.0.1', port: 8080, zone: 'game' })

sfs.addEventListener(SFS2X.SFSEvent.CONNECTION, (event) => {
  if (event.success) sfs.send(new SFS2X.LoginRequest('ada'))
})
sfs.addEventListener(SFS2X.SFSEvent.LOGIN, () => {
  sfs.send(new SFS2X.JoinRoomRequest('Lobby'))
})
sfs.addEventListener(SFS2X.SFSEvent.ROOM_JOIN, (event) => {
  const params = new SFS2X.SFSObject()
  params.putUtfString('text', 'hello')
  sfs.send(new SFS2X.ExtensionRequest('echo', params, event.room))
})
sfs.addEventListener(SFS2X.SFSEvent.EXTENSION_RESPONSE, (event) => {
  console.log(event.cmd, event.params.getUtfString('text'))
  sfs.disconnect()
})

sfs.connect()
```

It prints `echo hello`. Socket clients use the same zone and room names with port 9933. Carry on with the [SmartFoxServer 2X](/protocols/smartfox-2x) guide.

## Photon

Photon normally runs as separate servers. Players log in at a Name Server, find a lobby and get matched on a Master Server, and play in rooms held by Game Servers. `PhotonServer` puts all of them in one process on Photon's usual ports.

```ts twoslash
import { PhotonServer } from '@netifyjs/protocol/photon'

const server = await PhotonServer.of({
  token: {
    tokenKey: Bun.env['TOKEN_KEY'] ?? 'change me',
    hmacKey: Bun.env['HMAC_KEY'] ?? 'change me too',
  },
}).bind()

process.on('SIGINT', (): void => {
  void server.shutdown(5000)
})
```

The two keys sign the token a player carries from one server to the next. Set real secrets before anyone else connects.

A Photon Realtime, PUN or JavaScript SDK client can connect to the Name Server on this machine. From Bun, the package's own client makes the same trip:

```ts twoslash
import {
  CustomEvent,
  PhotonClient,
  PhotonValue,
  ReceiverGroup,
} from '@netifyjs/protocol/photon'

const client = await PhotonClient.of({
  hostname: '127.0.0.1',
  port: 5058,
  transport: 'udp',
  application: 'my-game',
  version: '1.0',
}).connect()

await client.createRoom('arena')
client.raise(1, PhotonValue.string('hello'), ReceiverGroup.ALL)

const event = await client.next<CustomEvent>(CustomEvent)
console.log(event.code, event.data?.text())

await client.disconnect()
```

It logs in at the Name Server on UDP port 5058, moves to the Master and creates a room on the Game Server. Then it raises an event and receives it back, printing `1 hello`. Logins, WebRPC and scaling are covered in the [Photon](/protocols/photon) guide.

## Next

- [Clients](/protocols/clients): official SDKs, Netify clients and load-test bots
- [Your own protocol](/protocols/custom): the full walkthrough for a format of your own
- [Across cores](/protocols/scaling): any of these servers on every core
