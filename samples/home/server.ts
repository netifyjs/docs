import {
  ChannelGroup,
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  ServerBootstrap,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const room = new ChannelGroup()

class Chat extends InboundHandlerAdapter<string> {
  public override channelActive({ channel }: HandlerContext): void {
    room.add(channel)
    room.writeAndFlush(`guest${String(channel.id)} joined\n`)
  }

  public override channelRead({ channel }: HandlerContext, line: string): void {
    room.writeAndFlush(
      `guest${String(channel.id)}: ${line}\n`,
      ChannelGroup.except(channel),
    )
  }
}

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast('lines', new LineBasedFrameDecoder({ maxLength: 512 }))
      .addLast('decoder', new StringDecoder())
      .addLast('encoder', new StringEncoder())
      .addLast('chat', new Chat())
  })
  .bind({ port: 9000 })

console.log(`Chat room on port ${String(server.port)}`)
