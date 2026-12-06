---
title: Pipelines
description: 'Every Netify connection has a pipeline of handlers. Add, remove and replace them, and follow a message from the socket to your code.'
---

# Pipelines

Every message on a connection passes through that connection's pipeline, a list of handlers you build in the bootstrap's setup function.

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

Incoming data runs top to bottom. `lines` splits the bytes into lines and `decoder` turns each line into a string, so `chat` gets one string at a time. When `chat` writes a string, it passes back up through `encoder` and becomes bytes. Since the decoders ignore writes and the encoder ignores reads, they can sit side by side.

Nearly everything uses `addLast`. `addBefore` and `replace` matter once you change a pipeline that's already running, like swapping in a different codec after a handshake, and the [reference](/reference/api#pipeline) has the rest.

The setup function runs once per connection, synchronously, before `channelActive`. If it throws, the error goes to `exceptionCaught` and the channel closes. Clients do the same with `new Bootstrap().handler(setup)`. A handler instance created outside the function and added inside ends up in every pipeline, which is only safe in the cases listed under [Sharing a handler](/guide/handlers#sharing-a-handler).

## Where a write starts

`context.write` starts at the handler that called it and only visits the outbound handlers between there and the socket. `context.channel.write` starts at the far end and visits all of them. Either works for `chat` above, since `encoder` sits between `chat` and the socket both ways.

An encoder has to write through its context, or its output loops back into it. The usual mistake, though, is adding an encoder after the handler that writes to it. The write never reaches the encoder and the socket rejects it with `Message type is not supported`.

## Changing the pipeline at runtime

Handlers can be added and removed at any time, even from inside another handler. A login step that replaces itself with the game handler once the player is in is a typical case.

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

After being replaced, `AuthHandler` can still write through its context and finish the call it's in. The new handler's `handlerAdded` runs first, then the old one's `handlerRemoved`, and anything the old handler passes on after that goes through the new one. A decoder that's removed while holding bytes hands them to the handler after it.

## Work from outside a read

A timer or a message from another channel can write to a channel at any time. Writes are synchronous and can't land in the middle of another handler's read. A flush made outside a read goes out at the end of the event loop turn.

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

A write that throws on its way out goes to `exceptionCaught` like any other handler error. `channel.closed` resolves after `channelInactive` has run, whichever side hung up. It's the easiest place to stop a timer like this one.

## Attributes

When several handlers need the same per-connection state, like the player's session, keep it in `channel.attributes`. Create each `AttributeKey` once and export it. Keys compare by identity, and two keys with the same name are still different keys.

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

State only one handler uses is simpler as a field on that handler, as long as each connection gets its own instance.

## Slow readers

Writes queue up until the socket takes them. If a client reads slowly the queue grows, and a handler that keeps writing ends up holding the backlog in memory. `channel.isWritable` turns false once the queue passes the high water mark, and `channelWritabilityChanged` fires each time it flips.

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

By default the high mark is 64 KiB and the low one 32 KiB. Past `maxPendingBytes` (4 MiB by default) the channel raises a `QueueFullError` and closes. Request and reply protocols rarely get anywhere near that. But if you stream a lot of data or push to clients on a timer, check `isWritable` or `await channel.writable()` between chunks. All the limits are under [ChannelOptions](/reference/options#channeloptions).

## ChannelGroup

A `ChannelGroup` is a set of channels you can write to in one call, like a chat room or a match. A channel that closes leaves every group it was in without any cleanup code.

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

The optional second argument to `writeAndFlush` picks which members get the message. `ChannelGroup.except(channel)` leaves out the sender, and any function from a channel to a boolean works too.

`writeAndFlush` runs the message through each member's pipeline and returns nothing. A failure on one channel goes to that channel's `exceptionCaught`. Pass a `ByteBuf` and each channel gets its own duplicate, so one channel's reads can't move another's indexes.

Groups are iterable, and `size`, `has` and `remove` behave as on a `Set`. `close()` closes every member (or the ones a matcher picks) and settles once they've all closed.

For game state there's `broadcast`. It sends bytes you've already encoded to every member with [`channel.send`](/guide/how-it-works#broadcasting) and returns how many it reached. Since it skips the pipelines, the bytes need their length prefix already.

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
