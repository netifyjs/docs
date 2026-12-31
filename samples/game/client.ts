import { createInterface } from 'node:readline'

import {
  Bootstrap,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  SimpleInboundHandler,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

class Printer extends SimpleInboundHandler<string> {
  protected override accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  protected override messageReceived(
    context: HandlerContext,
    text: string,
  ): void {
    console.log(text)
  }
}

const channel = await new Bootstrap()
  .handler((child: Channel): void => {
    child.pipeline
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 64 * 1024,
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
      .addLast<Printer>('printer', new Printer())
  })
  .connect({ hostname: '127.0.0.1', port: 9000 })

const send = (message: object): void => {
  channel.writeAndFlush(JSON.stringify(message))
}

send({ type: 'login', name: process.argv[2] ?? 'guest' })
send({ type: 'join', room: process.argv[3] ?? 'lobby' })

for await (const line of createInterface({ input: process.stdin })) {
  const [command, dx, dy] = line.split(' ')

  if (command === '/move') {
    send({ type: 'move', dx: Number(dx), dy: Number(dy) })
  } else if (line.trim() !== '') {
    send({ type: 'chat', text: line })
  }
}
