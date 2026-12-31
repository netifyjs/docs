import {
  AttributeKey,
  ChannelGroup,
  ConsoleLogger,
  DecoderError,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  MessageToMessageDecoder,
  MessageToMessageEncoder,
  ServerBootstrap,
  SimpleInboundHandler,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

type ClientMessage =
  | { readonly type: 'login'; readonly name: string }
  | { readonly type: 'join'; readonly room: string }
  | { readonly type: 'chat'; readonly text: string }

type ServerMessage =
  | { readonly type: 'welcome'; readonly rooms: readonly string[] }
  | { readonly type: 'refused'; readonly reason: string }
  | { readonly type: 'joined'; readonly room: string; readonly name: string }
  | { readonly type: 'left'; readonly room: string; readonly name: string }
  | { readonly type: 'chat'; readonly name: string; readonly text: string }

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
  public readonly name: string
  public readonly players: ChannelGroup

  public constructor(name: string) {
    this.name = name
    this.players = new ChannelGroup()
  }

  public send(message: ServerMessage): void {
    this.players.writeAndFlush(message)
  }
}

class Player {
  public readonly name: string
  public room: Room | null

  public constructor(name: string) {
    this.name = name
    this.room = null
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
      .addLast<JsonDecoder>('jsonDecoder', new JsonDecoder())
      .addLast<JsonEncoder>('jsonEncoder', new JsonEncoder())
      .addLast<GameHandler>('game', new GameHandler(world))
  })
  .bind({ port: 9000 })

console.log(`Game server on port ${String(server.port)}`)
