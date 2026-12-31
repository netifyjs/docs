import {
  ChannelGroup,
  ConsoleLogger,
  LineBasedFrameDecoder,
  ServerBootstrap,
  SimpleInboundHandler,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const logger = new ConsoleLogger()

class ChatHandler extends SimpleInboundHandler<string> {
  private readonly everyone: ChannelGroup

  public constructor(everyone: ChannelGroup) {
    super()

    this.everyone = everyone
  }

  public override channelActive(context: HandlerContext): void {
    const name = ChatHandler.nameOf(context.channel)
    const others = this.everyone.size

    context.writeAndFlush(`Welcome, ${name}. ${String(others)} already here.\n`)
    this.everyone.writeAndFlush(`${name} joined\n`)
    this.everyone.add(context.channel)
  }

  public override channelInactive(context: HandlerContext): void {
    this.everyone.remove(context.channel)
    this.everyone.writeAndFlush(`${ChatHandler.nameOf(context.channel)} left\n`)
  }

  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    logger.warn({ err: error, channel: context.channel.id }, 'Chat failed')
    void context.close()
  }

  protected override accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  protected override messageReceived(
    context: HandlerContext,
    line: string,
  ): void {
    if (line.trim() === '') return

    const name = ChatHandler.nameOf(context.channel)
    this.everyone.writeAndFlush(
      `${name}: ${line}\n`,
      ChannelGroup.except(context.channel),
    )
  }

  private static nameOf(channel: Channel): string {
    return `guest${String(channel.id)}`
  }
}

const everyone = new ChannelGroup()

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineBasedFrameDecoder>(
        'framer',
        new LineBasedFrameDecoder({ maxLength: 1024 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<ChatHandler>('chat', new ChatHandler(everyone))
  })
  .bind({ port: 9000 })

console.log(`Chat server on port ${String(server.port)}`)
