---
title: Pipelines
description: 'Every Netify connection has a pipeline of handlers. Add, remove and replace them, and follow a message from the socket to your code.'
---

# Pipelines

Each connection's messages pass through its pipeline, a list of handlers you build in the setup function.

```ts twoslash
import {
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  ServerBootstrap,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Answers chat lines
 * @class
 */
export class ChatHandler extends InboundHandlerAdapter<string> {
  /**
   * Sends the line back
   * @param context where this handler sits
   * @param line one line of text
   */
  public override channelRead(context: HandlerContext, line: string): void {
    context.writeAndFlush(`You said ${line}\n`)
  }
}

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineBasedFrameDecoder>(
        'lines',
        new LineBasedFrameDecoder({ maxLength: 1024 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<ChatHandler>('chat', new ChatHandler())
  })
  .bind({ port: 7000 })
```

Incoming data runs top to bottom and `chat` gets one string per line. Its writes pass back up through `encoder`. Decoders ignore writes and encoders ignore reads.

If a client sends `hi`, the read and the reply go like this:

| Direction | Handler   | What it does          | Passes on           |
| --------- | --------- | --------------------- | ------------------- |
| Read      | `lines`   | Cuts at the newline   | The bytes of `hi`   |
| Read      | `decoder` | Turns bytes into text | `'hi'`              |
| Read      | `chat`    | Writes a reply        | `'You said hi\n'`   |
| Write     | `encoder` | Turns text into bytes | Bytes to the socket |

`addBefore` and `replace` change a running pipeline, like a new codec after a handshake. The [reference](/reference/api#pipeline) has the rest.

The setup function runs once per connection, synchronously, before `channelActive`. If it throws, the error goes to `exceptionCaught` and the channel closes. Clients use `new Bootstrap().handler(setup)`. A handler created outside the function ends up in every pipeline, which is only safe in the cases under [Sharing a handler](/guide/handlers#sharing-a-handler).

## Where a write starts

`context.write` visits only the outbound handlers between the caller and the socket. `context.channel.write` starts at the far end and visits them all.

An encoder has to write through its context, or its output loops back into it. An encoder added after the handler that writes never sees the write, and the socket rejects it with `Message type is not supported`.

## Changing the pipeline at runtime

Handlers can be added and removed at any time, even from inside another handler.

```ts twoslash
import { InboundHandlerAdapter, type HandlerContext } from '@netifyjs/netify'

/**
 * Handles game commands
 * @class
 */
export class GameHandler extends InboundHandlerAdapter<string> {
  /**
   * Answers a command
   * @param context where this handler sits
   * @param line what they typed
   */
  public override channelRead(context: HandlerContext, line: string): void {
    context.writeAndFlush(`You said ${line}\n`)
  }
}

/**
 * Waits for the password, then steps aside
 * @class
 */
export class AuthHandler extends InboundHandlerAdapter<string> {
  /**
   * Swaps itself for the game handler on the right password
   * @param context where this handler sits
   * @param line what they typed
   */
  public override channelRead(context: HandlerContext, line: string): void {
    if (line !== 'hunter2') {
      void context.close()
      return
    }

    context.pipeline.replace(context.name, 'game', new GameHandler())
    context.writeAndFlush('Welcome\n')
  }
}
```

A replaced handler can still write through its context and finish its call. The new handler's `handlerAdded` runs before the old one's `handlerRemoved`, and anything the old one passes on goes through the new one. A removed decoder hands any bytes it's holding to the next handler.

## Work from outside a read

A timer or another channel can write to a channel at any time. Writes are synchronous and can't land in the middle of a read. A flush outside a read goes out at the end of the event loop turn.

```ts twoslash
import { type Channel } from '@netifyjs/netify'

/**
 * Sends a tick every 50 ms
 * @param channel the new connection
 */
export function tick(channel: Channel): void {
  const timer = setInterval((): void => {
    channel.writeAndFlush('tick\n')
  }, 50)

  void channel.closed.then((): void => {
    clearInterval(timer)
  })
}
```

A write that throws goes to `exceptionCaught`. `channel.closed` resolves after `channelInactive`, whichever side hung up.

## Attributes

Per-connection state that several handlers share goes in `channel.attributes`. Create each `AttributeKey` once and export it. Keys compare by identity. Two keys with the same name are different.

```ts twoslash
import {
  AttributeKey,
  InboundHandlerAdapter,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * A logged in player
 */
export type Session = {
  /**
   * The player name
   */
  readonly name: string
}

/**
 * Where the session is kept
 */
export const SESSION: AttributeKey<Session> = new AttributeKey<Session>(
  'session',
)

/**
 * Logs players in
 * @class
 */
export class LoginHandler extends InboundHandlerAdapter<string> {
  /**
   * Keeps the session, or replies to a known player
   * @param context where this handler sits
   * @param line one line of text
   */
  public override channelRead(context: HandlerContext, line: string): void {
    const attributes = context.channel.attributes

    const session = attributes.get<Session>(SESSION)
    if (session !== null) {
      context.writeAndFlush(`${session.name}: ${line}\n`)
      return
    }

    attributes.set<Session>(SESSION, { name: line })
    context.writeAndFlush(`Hello, ${line}\n`)
  }
}
```

State only one handler uses can be a field, if each connection gets its own instance.

## Slow readers

Writes queue until the socket takes them, and a slow client makes the queue grow. `channel.isWritable` turns false past the high water mark, and `channelWritabilityChanged` fires each time it flips.

```ts twoslash
import {
  InboundHandlerAdapter,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Stops streaming while the peer catches up
 * @class
 */
export class StreamHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Sends more once the channel can take it
   * @param context where this handler sits
   */
  public override channelWritabilityChanged(context: HandlerContext): void {
    if (context.channel.isWritable) this.sendMore(context.channel)
  }

  /**
   * Writes until the channel is full
   * @param channel the new connection
   */
  private sendMore(channel: Channel): void {
    while (channel.isWritable) channel.writeAndFlush(new Uint8Array(1024))
  }
}

const server = await new ServerBootstrap()
  .childOptions({ highWaterMark: 128 * 1024, lowWaterMark: 64 * 1024 })
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<StreamHandler>('stream', new StreamHandler())
  })
  .bind({ port: 7000 })
```

The high mark defaults to 64 KiB and the low one to 32 KiB. Past `maxPendingBytes` (4 MiB) the channel raises a `QueueFullError` and closes. If you stream or push on a timer, check `isWritable` or `await channel.writable()` between chunks. All the limits are under [ChannelOptions](/reference/options#channeloptions).

## ChannelGroup

A `ChannelGroup` is a set of channels you write to in one call. A closed channel leaves its groups on its own.

```ts twoslash
import {
  ChannelGroup,
  InboundHandlerAdapter,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Relays each line to the rest of the room
 * @class
 */
export class RoomHandler extends InboundHandlerAdapter<string> {
  /**
   * Everyone in the room
   */
  private readonly room: ChannelGroup

  /**
   * @param room where they're playing
   */
  public constructor(room: ChannelGroup) {
    super()

    this.room = room
  }

  /**
   * Joins the room
   * @param context where this handler sits
   */
  public override channelActive(context: HandlerContext): void {
    this.room.add(context.channel)

    context.fireChannelActive()
  }

  /**
   * Sends the line to everyone else
   * @param context where this handler sits
   * @param line one line of text
   */
  public override channelRead(context: HandlerContext, line: string): void {
    this.room.writeAndFlush(`${line}\n`, ChannelGroup.except(context.channel))
  }
}
```

The second argument to `writeAndFlush` picks members. `ChannelGroup.except(channel)` leaves out the sender, and any function from a channel to a boolean works too.

`writeAndFlush` runs the message through each member's pipeline. A failure goes to that channel's `exceptionCaught`. Each channel gets its own duplicate of a `ByteBuf`.

Groups are iterable, and `size`, `has` and `remove` work as on a `Set`. `close()` closes every member, or the ones a matcher picks, and settles once they're all closed.

`broadcast` sends already encoded bytes to every member with [`channel.send`](/guide/how-it-works#broadcasting) and returns how many it reached. It skips the pipelines, so the bytes need their length prefix already.

```ts twoslash
import { ByteBuf, ChannelGroup, type Channel } from '@netifyjs/netify'

/**
 * Sends the tick number to players who can keep up
 * @param match everyone in the match
 * @param tick which tick this is
 */
export function sendTick(match: ChannelGroup, tick: number): number {
  const frame = ByteBuf.allocate(6).writeUint16(4).writeUint32(tick)

  return match.broadcast(
    frame,
    (channel: Channel): boolean => channel.isWritable,
  )
}
```

## Next

- [Rooms and broadcasts](/recipes/rooms), built on `ChannelGroup`
- [Game servers](/scaling/games) for tick loops and sending to many players
