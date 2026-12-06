---
title: 'Tutorial: a chat server'
description: 'Build a TCP chat server with Netify that splits input into lines, sends each line to everyone and says when people join or leave.'
---

# A chat server

The first part is a TCP chat server. Anyone who connects can type a line and everyone else sees it with the sender's name in front, along with a note whenever someone joins or leaves.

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

Start it, then open two more terminals and connect to it from each.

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

TCP gives you a stream of bytes, and it doesn't keep track of where one message ends and the next begins. If a client types `hello` and then `world`, the server might get both lines in one read, or `hel` in one read and `lo\nworld\n` in the next. Something has to put the pieces back together before your code can treat them as lines.

Netify does that work in a pipeline. Every connection is a `Channel`, and every channel has its own pipeline, a list of handlers that each do one small job. Bytes from the socket go in at the front and pass through the handlers in order. When your code writes a reply, it travels the other way, back towards the socket.

The function you give `childHandler` runs once for each new connection and builds its pipeline:

| Name      | Class                   | Job                                                      |
| --------- | ----------------------- | -------------------------------------------------------- |
| `framer`  | `LineBasedFrameDecoder` | Holds bytes until it has a whole line, then passes it on |
| `decoder` | `StringDecoder`         | Turns the line's bytes into a `string`                   |
| `encoder` | `StringEncoder`         | Turns the strings you write into bytes                   |
| `chat`    | `ChatHandler`           | Your code, which sees one `string` per line              |

The order matters for writes as well as reads. When `ChatHandler` writes a string, the write starts at `ChatHandler` and moves towards the front, passing `StringEncoder` on the way. If you added the encoder after `ChatHandler`, the write would never reach it and the socket would refuse a raw string.

The framer strips the newline off each line, and every reply adds one back. Always give it a `maxLength`, because without one a client that never sends a newline makes the server buffer forever. A line longer than the limit raises an error and the connection closes.

Each connection gets a new `ChatHandler`, but they all share the one `everyone` group created outside `childHandler`, and that's how one player's line reaches the others.

## The handler

`ChatHandler` extends `SimpleInboundHandler<string>`. Its `accepts` method says which messages it wants, and those arrive in `messageReceived` already typed as `string`. Anything else would carry on down the pipeline.

`channelActive` runs once a client has connected and its pipeline is ready. The welcome goes to the newcomer through `context.writeAndFlush`. The "joined" note goes to the group before the new channel is added, which keeps the newcomer from hearing about their own arrival.

A `ChannelGroup` is a set of channels you can write to in one call. `writeAndFlush` on the group sends the message through each member's own pipeline, where its `StringEncoder` turns it into bytes. The second argument is a matcher that picks who gets it, and `ChannelGroup.except(context.channel)` picks everyone but the sender.

`channelInactive` runs once when the connection closes, whether the client hung up or the server closed it. Closed channels drop out of a group anyway. The handler removes the channel first so the "left" note only goes to people who are still there.

None of these writes wait for the network. `writeAndFlush` returns straight away and Netify sends the bytes once it's done with the current read (there's more on timing under [Writing](/guide/how-it-works#writing)).

Errors from any handler in the pipeline end up in `exceptionCaught`, including the one the framer raises for an overlong line. This one logs the error with a `ConsoleLogger` and closes the connection. Leave it out and Netify logs the error but keeps the connection open.

Names are `guest` plus the channel's id for now. Players pick their own in the next part.

## A client in Bun

If you don't have `nc`, a few lines of Bun do the same job. Run `bun client.ts` in two terminals.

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
