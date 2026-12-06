---
title: 'Tutorial: a browser client'
description: 'Add a Netify WebSocket server next to the TCP one, reuse the same game handler, and play from a small HTML page with a canvas.'
---

# A browser client

Browsers can't open TCP sockets, so a web page has no way to reach the server from the last part. This part adds a WebSocket server next to the TCP one, running the same game handler, plus a single HTML page that logs in, steers with the arrow keys and draws everyone in the room.

## WebSocket next to TCP

A WebSocket connection starts as an HTTP request that asks to switch protocols. After that, both sides send whole messages, and WebSocket marks where each one ends. A browser can open one with `new WebSocket(url)`.

Netify's `WebSocketBootstrap` runs on `Bun.serve`, and Bun deals with the upgrade, the framing and pings. Your pipeline gets one frame object per message, a `TextWebSocketFrame` for text. Since WebSocket already keeps messages apart, there's no framer and no length prefix. A small decoder that turns text frames into strings is enough to reach the JSON handlers you already have.

Both servers share one `World`, and a player in a browser can stand in the same room as a player on TCP.

## The server

Replace `server.ts` with this version.

::: code-group

```ts twoslash [server.ts]
import {
  AttributeKey,
  ByteBuf,
  ChannelGroup,
  ConsoleLogger,
  DecoderError,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  MessageToMessageDecoder,
  MessageToMessageEncoder,
  QueueFullError,
  ServerBootstrap,
  SimpleInboundHandler,
  StringDecoder,
  StringEncoder,
  TextWebSocketFrame,
  WebSocketBootstrap,
  WebSocketChannel,
  type Channel,
  type ChannelMatcher,
  type HandlerContext,
} from '@netifyjs/netify'

type ClientMessage =
  | { readonly type: 'login'; readonly name: string }
  | { readonly type: 'join'; readonly room: string }
  | { readonly type: 'chat'; readonly text: string }
  | { readonly type: 'move'; readonly dx: number; readonly dy: number }

type Position = {
  readonly name: string
  readonly x: number
  readonly y: number
}

type ServerMessage =
  | { readonly type: 'welcome'; readonly rooms: readonly string[] }
  | { readonly type: 'refused'; readonly reason: string }
  | { readonly type: 'joined'; readonly room: string; readonly name: string }
  | { readonly type: 'left'; readonly room: string; readonly name: string }
  | { readonly type: 'chat'; readonly name: string; readonly text: string }
  | { readonly type: 'state'; readonly players: readonly Position[] }

class TextFrameDecoder extends MessageToMessageDecoder<
  TextWebSocketFrame,
  string
> {
  protected override accepts(message: unknown): message is TextWebSocketFrame {
    return message instanceof TextWebSocketFrame
  }

  protected override decode(
    context: HandlerContext,
    frame: TextWebSocketFrame,
    out: string[],
  ): void {
    out.push(frame.text())
  }
}

class JsonDecoder extends MessageToMessageDecoder<string, ClientMessage> {
  protected override accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  protected override decode(
    context: HandlerContext,
    text: string,
    out: ClientMessage[],
  ): void {
    const message: unknown = JSON.parse(text)
    if (!JsonDecoder.valid(message)) {
      throw new DecoderError('Message is not valid')
    }

    out.push(message)
  }

  private static valid(value: unknown): value is ClientMessage {
    if (typeof value !== 'object' || value === null) return false

    const fields = value as Record<string, unknown>
    switch (fields['type']) {
      case 'login':
        return typeof fields['name'] === 'string'
      case 'join':
        return typeof fields['room'] === 'string'
      case 'chat':
        return typeof fields['text'] === 'string'
      case 'move':
        return (
          typeof fields['dx'] === 'number' && typeof fields['dy'] === 'number'
        )
      default:
        return false
    }
  }
}

class JsonEncoder extends MessageToMessageEncoder<ServerMessage, string> {
  protected override accepts(message: unknown): message is ServerMessage {
    return typeof message === 'object' && message !== null && 'type' in message
  }

  protected override encode(
    context: HandlerContext,
    message: ServerMessage,
    out: string[],
  ): void {
    out.push(JSON.stringify(message))
  }
}

class Room {
  public static readonly width: number = 640
  public static readonly height: number = 360
  private static readonly utf8: TextEncoder = new TextEncoder()
  private static readonly overTcp: ChannelMatcher = (
    channel: Channel,
  ): boolean => channel.isWritable && !(channel instanceof WebSocketChannel)
  private static readonly overWebSocket: ChannelMatcher = (
    channel: Channel,
  ): boolean => channel.isWritable && channel instanceof WebSocketChannel

  public readonly name: string
  public readonly players: ChannelGroup

  public constructor(name: string) {
    this.name = name
    this.players = new ChannelGroup()
  }

  public send(message: ServerMessage): void {
    this.players.writeAndFlush(message)
  }

  public tick(): void {
    if (this.players.size === 0) return

    const positions: Position[] = []
    for (const channel of this.players) {
      const player = channel.attributes.get<Player>(playerKey)
      if (player === null) continue

      player.step()
      positions.push({ name: player.name, x: player.x, y: player.y })
    }

    const state: ServerMessage = { type: 'state', players: positions }
    const body = Room.utf8.encode(JSON.stringify(state))
    this.players.broadcast(Room.prefixed(body), Room.overTcp)
    this.players.broadcast(body, Room.overWebSocket)
  }

  private static prefixed(body: Uint8Array): ByteBuf {
    return ByteBuf.allocate(4 + body.length)
      .writeUint32(body.length)
      .writeBytes(body)
  }
}

class Player {
  public static readonly speed: number = 5

  public readonly name: string
  public room: Room | null
  public x: number
  public y: number
  private dx: number
  private dy: number

  public constructor(name: string) {
    this.name = name
    this.room = null
    this.x = 0
    this.y = 0
    this.dx = 0
    this.dy = 0
  }

  public place(): void {
    this.x = Math.floor(Math.random() * Room.width)
    this.y = Math.floor(Math.random() * Room.height)
  }

  public steer(dx: number, dy: number): void {
    this.dx = Player.clamp(dx, -1, 1)
    this.dy = Player.clamp(dy, -1, 1)
  }

  public step(): void {
    this.x = Player.clamp(this.x + this.dx * Player.speed, 0, Room.width)
    this.y = Player.clamp(this.y + this.dy * Player.speed, 0, Room.height)
  }

  private static clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value))
  }
}

const playerKey = new AttributeKey<Player>('player')

class World {
  public readonly rooms: Map<string, Room>
  public readonly names: Set<string>

  public constructor(rooms: readonly string[]) {
    this.rooms = new Map<string, Room>()
    this.names = new Set<string>()

    for (const name of rooms) {
      this.rooms.set(name, new Room(name))
    }
  }

  public tick(): void {
    for (const room of this.rooms.values()) {
      room.tick()
    }
  }
}

const logger = new ConsoleLogger()

class GameHandler extends SimpleInboundHandler<ClientMessage> {
  private readonly world: World

  public constructor(world: World) {
    super()

    this.world = world
  }

  public override channelInactive(context: HandlerContext): void {
    const player = context.channel.attributes.get<Player>(playerKey)
    if (player === null) return

    this.leave(context.channel, player)
    this.world.names.delete(player.name)
  }

  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    if (error instanceof QueueFullError) {
      logger.warn({ channel: context.channel.id }, 'Player fell behind')
      return
    }

    logger.warn({ err: error, channel: context.channel.id }, 'Player failed')
    void context.close()
  }

  protected override accepts(message: unknown): message is ClientMessage {
    return typeof message === 'object' && message !== null
  }

  protected override messageReceived(
    context: HandlerContext,
    message: ClientMessage,
  ): void {
    if (message.type === 'login') {
      this.login(context, message.name)
      return
    }

    const player = context.channel.attributes.get<Player>(playerKey)
    if (player === null) {
      GameHandler.reply(context, { type: 'refused', reason: 'Log in first' })
      return
    }

    switch (message.type) {
      case 'join':
        this.join(context, player, message.room)
        break
      case 'chat':
        this.chat(context, player, message.text)
        break
      case 'move':
        player.steer(message.dx, message.dy)
        break
    }
  }

  private login(context: HandlerContext, name: string): void {
    const reason = this.refusal(context.channel, name)
    if (reason !== null) {
      GameHandler.reply(context, { type: 'refused', reason })
      return
    }

    this.world.names.add(name)
    context.channel.attributes.set<Player>(playerKey, new Player(name))
    GameHandler.reply(context, {
      type: 'welcome',
      rooms: [...this.world.rooms.keys()],
    })
  }

  private refusal(channel: Channel, name: string): string | null {
    if (channel.attributes.has<Player>(playerKey)) return 'Already logged in'
    if (!/^\w{1,16}$/.test(name)) return 'Name is not allowed'
    if (this.world.names.has(name)) return 'Name is taken'

    return null
  }

  private join(context: HandlerContext, player: Player, name: string): void {
    const room = this.world.rooms.get(name)
    if (room === undefined) {
      GameHandler.reply(context, { type: 'refused', reason: 'No such room' })
      return
    }

    if (room === player.room) return

    this.leave(context.channel, player)
    player.room = room
    player.place()
    room.players.add(context.channel)
    room.send({ type: 'joined', room: room.name, name: player.name })
  }

  private leave(channel: Channel, player: Player): void {
    const room = player.room
    if (room === null) return

    room.players.remove(channel)
    player.room = null
    room.send({ type: 'left', room: room.name, name: player.name })
  }

  private chat(context: HandlerContext, player: Player, text: string): void {
    if (player.room === null) {
      GameHandler.reply(context, { type: 'refused', reason: 'Join a room' })
      return
    }

    player.room.send({
      type: 'chat',
      name: player.name,
      text: text.slice(0, 200),
    })
  }

  private static reply(context: HandlerContext, message: ServerMessage): void {
    context.writeAndFlush(message)
  }
}

const world = new World(['lobby', 'forest', 'cave'])

const play = (channel: Channel): void => {
  channel.pipeline
    .addLast<JsonDecoder>('jsonDecoder', new JsonDecoder())
    .addLast<JsonEncoder>('jsonEncoder', new JsonEncoder())
    .addLast<GameHandler>('game', new GameHandler(world))
}

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 4096,
          lengthFieldLength: 4,
          initialBytesToStrip: 4,
        }),
      )
      .addLast<LengthFieldPrepender>(
        'prepender',
        new LengthFieldPrepender({ lengthFieldLength: 4 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())

    play(channel)
  })
  .bind({ port: 9000 })

const web = await new WebSocketBootstrap()
  .options({ path: '/play', maxPayloadLength: 4096 })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<TextFrameDecoder>('text', new TextFrameDecoder())

    play(channel)
  })
  .bind({ port: 8080 })

const page = Bun.serve({
  port: 3000,
  fetch: (): Response =>
    new Response(Bun.file(`${import.meta.dir}/client.html`)),
})

setInterval((): void => {
  world.tick()
}, 1000 / 20)

console.log(`Game server on port ${String(server.port)}`)
console.log(`WebSocket server on port ${String(web.port)}`)
console.log(`Open ${page.url.href} in a browser`)
```

:::

## What changed

`TextFrameDecoder` turns each `TextWebSocketFrame` into a string with `text()`. From there `JsonDecoder` takes over as it does on TCP.

`play` adds the handlers both servers share. The TCP server adds its framer and string codecs before calling it, while the WebSocket server only adds `TextFrameDecoder`. `GameHandler` hasn't changed at all.

Writes need no new code either. `JsonEncoder` turns a `ServerMessage` into a string and a WebSocket channel sends a string as a text message, and that's all `Room.send` and the replies need to reach a browser.

`path` makes the server answer upgrades on `/play` only, and `maxPayloadLength` caps the size of a message from the browser, much as `maxFrameLength` does on TCP.

The tick is the one place that knows about the two kinds of player. `broadcast` sends bytes exactly as you give them, and the two sides want different bytes. TCP players need the 4-byte length in front, but WebSocket frames each message itself and its players don't. The tick still encodes the state once, then sends the prefixed copy to TCP channels and the plain bytes to WebSocket channels, picked by two matchers. Bytes sent to a WebSocket channel go out as a binary message, which the page turns back into text.

`Bun.serve` at the bottom serves `client.html` on port 3000. The game itself uses ports 9000 and 8080.

## The page

Save this as `client.html` next to `server.ts`.

::: code-group

```html [client.html]
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Dots</title>
    <style>
      body {
        font-family: sans-serif;
      }
      canvas {
        display: block;
        border: 1px solid #999;
        margin: 1em 0;
      }
    </style>
  </head>
  <body>
    <form id="login">
      <input id="name" placeholder="Your name" maxlength="16" required />
      <button>Play</button>
    </form>
    <canvas id="world" width="640" height="360"></canvas>
    <ul id="log"></ul>

    <script type="module">
      const canvas = document.querySelector('#world')
      const draw = canvas.getContext('2d')
      const log = document.querySelector('#log')
      const decoder = new TextDecoder()
      const arrows = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }
      const held = new Set()
      let socket = null
      let me = ''

      document.querySelector('#login').addEventListener('submit', (event) => {
        event.preventDefault()
        me = document.querySelector('#name').value

        socket = new WebSocket(`ws://${location.hostname}:8080/play`)
        socket.binaryType = 'arraybuffer'
        socket.onopen = () => {
          send({ type: 'login', name: me })
          send({ type: 'join', room: 'lobby' })
        }
        socket.onmessage = (event) => {
          const text =
            typeof event.data === 'string'
              ? event.data
              : decoder.decode(event.data)
          receive(JSON.parse(text))
        }
        socket.onclose = () => note('Disconnected')
      })

      function send(message) {
        if (socket?.readyState !== WebSocket.OPEN) return

        socket.send(JSON.stringify(message))
      }

      function receive(message) {
        switch (message.type) {
          case 'state':
            render(message.players)
            break
          case 'joined':
            note(`${message.name} joined ${message.room}`)
            break
          case 'left':
            note(`${message.name} left ${message.room}`)
            break
          case 'chat':
            note(`${message.name}: ${message.text}`)
            break
          case 'refused':
            note(`Refused: ${message.reason}`)
            break
        }
      }

      function render(players) {
        draw.clearRect(0, 0, canvas.width, canvas.height)
        for (const player of players) {
          draw.fillStyle = player.name === me ? 'crimson' : 'steelblue'
          draw.beginPath()
          draw.arc(player.x, player.y, 6, 0, Math.PI * 2)
          draw.fill()
          draw.fillText(player.name, player.x + 9, player.y + 4)
        }
      }

      function note(text) {
        const item = document.createElement('li')
        item.textContent = text
        log.prepend(item)
      }

      function steer() {
        let dx = 0
        let dy = 0
        for (const key of held) {
          dx += arrows[key][0]
          dy += arrows[key][1]
        }
        send({ type: 'move', dx, dy })
      }

      addEventListener('keydown', (event) => {
        if (!(event.key in arrows)) return
        event.preventDefault()
        if (held.has(event.key)) return

        held.add(event.key)
        steer()
      })

      addEventListener('keyup', (event) => {
        if (held.delete(event.key)) steer()
      })
    </script>
  </body>
</html>
```

:::

The form opens the socket, then sends `login` and `join` once it's open. `binaryType = 'arraybuffer'` makes binary messages arrive as an `ArrayBuffer`, and `TextDecoder` turns those back into text. Replies and chat come in as text already.

Arrow keys go into the `held` set, and `steer` adds up their directions and sends a `move`. Holding a key down fires `keydown` over and over, and the `held.has` check stops each repeat from sending another `move`. The page doesn't move anything itself. It draws whatever the latest `state` says, with your own dot in red.

## Playing

```sh
bun server.ts
```

Open `http://localhost:3000` in two browser windows and log in with a different name in each. Move in one and the dot moves in both. The TCP client from the last part joins the same lobby with `bun client.ts ada lobby`.

## Next

- [WebSocket](/transports/websocket) covers checking clients before they connect, Bun's topics for rooms, and the other server options.
- [Game servers](/scaling/games) shows packed state, zones and running across several cores.
- [Deploying](/production/deploying) walks through putting a server online.
