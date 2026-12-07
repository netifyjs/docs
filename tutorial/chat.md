---
title: 'Tutorial: a chat server'
description: 'Build a TCP chat server with Netify that splits input into lines, sends each line to everyone and says when people join or leave.'
---

# A chat server

Anyone who connects can type a line and everyone else sees it with the sender's name in front.

## The server

Create `server.ts` in your project.

::: code-group

```ts twoslash [server.ts]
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
```

:::

Start it, then connect from two more terminals.

```sh
bun server.ts
nc localhost 9000
```

Type a line in one `nc` window and it shows up in the other.

```text
Welcome, guest2. 1 already here.
guest1: hello
hi there
guest1 left
```

## The pipeline

TCP is a stream of bytes. Two lines can arrive in one read, or one line across two. Something has to put the pieces back together.

Every connection is a `Channel` with its own pipeline, a list of handlers that each do one job. Bytes from the socket pass through them in order, and writes travel the other way.

The function you give `childHandler` builds the pipeline for each new connection:

| Name      | Class                   | Job                                                      |
| --------- | ----------------------- | -------------------------------------------------------- |
| `framer`  | `LineBasedFrameDecoder` | Holds bytes until it has a whole line, then passes it on |
| `decoder` | `StringDecoder`         | Turns the line's bytes into a `string`                   |
| `encoder` | `StringEncoder`         | Turns the strings you write into bytes                   |
| `chat`    | `ChatHandler`           | Your code, which sees one `string` per line              |

A write from `ChatHandler` moves towards the front, passing `StringEncoder`. Add the encoder after `ChatHandler` and the socket would refuse the raw string.

The framer strips each newline and every reply adds one back. Always give it a `maxLength`, or a client that never sends a newline makes the server buffer forever. A longer line raises an error and the connection closes.

Every `ChatHandler` shares the one `everyone` group created outside `childHandler`.

## The handler

`ChatHandler` extends `SimpleInboundHandler<string>`. `accepts` says which messages it wants, and they arrive in `messageReceived` typed as `string`.

`channelActive` runs once the client has connected. The welcome goes through `context.writeAndFlush`. The "joined" note goes out before the channel joins the group, so the newcomer doesn't hear it.

A `ChannelGroup` is a set of channels you write to in one call. Its `writeAndFlush` sends through each member's pipeline. `ChannelGroup.except(context.channel)` picks everyone but the sender.

`channelInactive` runs once when the connection closes, whoever hung up. The handler removes the channel first so the "left" note only reaches people still there.

`writeAndFlush` returns straight away and Netify sends the bytes once the current read is done. There's more under [Writing](/guide/how-it-works#writing).

Errors from any handler end up in `exceptionCaught`, including the framer's overlong line. This one logs it with a `ConsoleLogger` and closes the connection. Without it, Netify logs the error and keeps the connection open.

Names are `guest` plus the channel's id for now.

## A client in Bun

If you don't have `nc`, run `bun client.ts` in two terminals.

::: code-group

```ts twoslash [client.ts]
import type { Socket } from 'bun'

const socket = await Bun.connect({
  hostname: '127.0.0.1',
  port: 9000,
  socket: {
    data(socket: Socket, data: Buffer): void {
      process.stdout.write(data)
    },
  },
})

for await (const line of console) {
  socket.write(`${line}\n`)
}
```

:::

## Next

- [Logins and rooms](/tutorial/rooms) gives players names and rooms, and moves to JSON messages.
- [Handlers](/guide/handlers) lists every callback a handler can override.
