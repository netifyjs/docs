---
title: How Netify works
description: "What happens between Bun's socket and your handler. Channels, pipelines, synchronous handlers, writes, flushes and closing."
---

# How it works

Between a client's socket and your handler, Netify decides how data reaches your code, when your replies actually leave and what to do with a client that can't keep up. You can build a server without knowing any of it, but it explains why the API looks the way it does.

## Channels and pipelines

A channel is one open connection. On a TCP server each client gets its own `Channel`, and that's what you write to, close, or ask whether the client is still there.

Every channel also has a pipeline, an ordered list of handlers. Each handler is a small class with one job, like splitting bytes into lines or answering a chat message. This is the pipeline from [Your first server](/guide/first-server#lines-of-text):

```text
socket
  |
 head
  |      framer     LineBasedFrameDecoder   inbound
  |      decoder    StringDecoder           inbound
  |      encoder    StringEncoder           outbound
  |      shout      ShoutHandler            inbound
  |
 tail
```

The head is the end next to the socket and the tail is the far end. Events go both ways:

- **Inbound** events start at the socket and move from head to tail. Incoming data is one, and so are a connection opening (`channelActive`) or closing (`channelInactive`).
- **Outbound** operations start in your code and move from tail to head. Writes, flushes and closes are outbound. When one reaches the head, Netify turns it into a socket call.

A handler takes part in one direction, or both if it's a duplex handler. The two decoders in the diagram only see incoming data and the encoder only sees writes. They sit side by side without getting in each other's way.

To pass an event on, an inbound handler calls a `fire` method on its context, like `context.fireChannelRead(line)`. If it doesn't, the event stops there. A decoder is nothing more than an inbound handler that takes in one type and fires another (bytes in, strings out).

### Where a write starts

Each handler gets a `HandlerContext` marking its own place in the pipeline. Where a write starts depends on what you call it on:

- `context.write` starts at the current handler and only passes the outbound handlers between it and the head.
- `channel.write` starts at the tail and passes every outbound handler.

Handlers mostly write through `context`. An encoder therefore has to sit before the handlers that rely on it, since a handler's writes never reach an encoder added after it.

When you add a handler, Netify notes which callbacks it overrides and events skip the rest. The pass-through methods on the adapter base classes never actually run.

### Errors

When a handler throws, or a promise it returned rejects, the error goes to `exceptionCaught`, starting at that handler and moving towards the tail until one overrides it. Errors thrown by an outbound `write`, `flush` or `close` end up there too.

An error nobody handles is logged as a warning and the connection stays open. A peer resetting the connection is different: that's logged at debug level and the channel closes. Give the last handler in each pipeline an `exceptionCaught` and decide there whether to close.

## Handlers run synchronously

Bun hands the channel a chunk of bytes, and the channel runs that chunk through the whole pipeline before it takes the next one. Nothing is awaited between one handler and the next. Netty works the same way.

Two messages from the same client never run at once, and your handler's state can't change halfway through a call. There's also no promise to create and wait on for every message.

An inbound method may still return a promise. Netify doesn't wait for it, though. It only catches a rejection and passes it to `exceptionCaught`, and the next message from that client can arrive as soon as your method returns, finished or not. If later messages need to wait, pause reads.

```ts twoslash
import { SimpleInboundHandler, type HandlerContext } from '@netifyjs/netify'

/**
 * Looks up players by name
 */
export type Players = {
  /**
   * Finds a player
   * @param name the player's name
   */
  readonly find: (name: string) => Promise<string | null>
}

/**
 * Logs a player in by name
 * @class
 */
export class LoginHandler extends SimpleInboundHandler<string> {
  /**
   * Where players are looked up
   */
  private readonly players: Players

  /**
   * @param players where players are looked up
   */
  public constructor(players: Players) {
    super()

    this.players = players
  }

  /**
   * Takes strings
   * @param message what came in
   */
  protected override accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  /**
   * Finds the player and says hello
   * @param context where this handler sits
   * @param name the player's name
   */
  protected override async messageReceived(
    context: HandlerContext,
    name: string,
  ): Promise<void> {
    const channel = context.channel
    channel.pauseReads()

    try {
      const player = await this.players.find(name)
      if (player === null) {
        void channel.close()
        return
      }

      context.writeAndFlush(`Welcome back, ${player}\n`)
    } finally {
      channel.resumeReads()
    }
  }
}
```

Call `pauseReads` before the first `await`, while the read is still going. The next line from this client then waits for `resumeReads`, and every other channel carries on as normal. Two handlers can pause the same channel safely, because pauses are counted. There's more in [Async work](/guide/handlers#async-work).

While reads are paused the socket stops reading where Bun allows it, and TCP's own flow control slows the client down. Anything that still arrives waits in an ordered backlog. Past `maxBacklogBytes` (1 MiB by default) the channel fails with `Read backlog is full` and closes. If a decoder had already split a chunk into several messages, it holds back the ones it hasn't passed on yet until the resume.

The setup function you pass to the bootstrap is synchronous too. By the time `channelActive` or the first `channelRead` runs, the pipeline is complete.

## Writing

`write`, `flush` and `writeAndFlush` return nothing. A write runs through the outbound handlers and waits in the channel's outbound buffer. A flush marks everything there as ready, and a little later Netify sends it in one system call. Each system call has a fixed cost, and a server making one per reply spends a lot of its time on them.

When the flush goes out depends on where you call it:

- A flush during the channel's own read goes out once the read is done, after `channelReadComplete`.
- A flush from anywhere else, like a timer or another channel's read, goes out at the end of the current event loop turn.

So if one socket chunk holds fifty messages and your handler answers each with `writeAndFlush`, the fifty replies still leave in one write without any batching on your part. A write that's never flushed sits in the buffer until something flushes it. To group even more, set `flushDelay` on the channel and flushes wait that many milliseconds.

Small writes are copied into a staging area shared by every channel. Big ones are queued by reference, so don't change a `Uint8Array` after writing it. A `ByteBuf` you write counts as borrowed and gets copied if it's still waiting when the read ends. You can write a pooled frame straight back without retaining it.

A write that reaches the head as something other than bytes, like a string with no encoder in front of it, throws `Message type is not supported` into `exceptionCaught`.

### Waiting for the socket

Since writes don't return promises, you ask the channel when you need to know the bytes went out.

```ts twoslash
import { type Channel } from '@netifyjs/netify'

declare const channel: Channel
// ---cut---
channel.writeAndFlush(new TextEncoder().encode('Saved\n'))
await channel.flushed()
```

`flushed()` settles once everything written so far has been handed to the socket, and calls waiting for the same point share one promise. It rejects if the channel closes first. Bear in mind that "handed to the socket" means Bun has taken the bytes, not that the client has read them.

### Backpressure

If you send faster than a client reads, the bytes pile up in the channel's buffer. Left alone, the server's memory fills with data the client isn't taking. That's backpressure.

Netify tracks it with two marks. Once more than the high water mark (64 KiB by default) is waiting, `channel.isWritable` turns false and `channelWritabilityChanged` fires. It turns true again when the queue drains below the low water mark (32 KiB). When you're streaming a lot of data, stop while `isWritable` is false or wait for `writable()`.

```ts twoslash
import { type Channel } from '@netifyjs/netify'

declare const channel: Channel
declare const chunks: Uint8Array[]
// ---cut---
for (const chunk of chunks) {
  channel.writeAndFlush(chunk)
  if (!channel.isWritable) await channel.writable()
}
```

Writes still queue past the high water mark. Past `maxPendingBytes` (4 MiB by default), though, the channel gives up on the client: it passes a `QueueFullError` to `exceptionCaught` and closes the connection without sending what's left. All the defaults are in [Options](/reference/options#channeloptions).

### Broadcasting

When many clients need the same message, like a game state update, encoding it again for each one is wasted work. `channel.send(bytes)` takes bytes that are already encoded and puts them straight in the outbound buffer, skipping the handlers, then flushes. Encode once and send the same array to every channel that needs it. Each one queues a reference without copying.

Because the bytes skip your encoders, they must already include any framing those encoders would have added, like a length prefix. And don't change the array after sending it.

`ChannelGroup.broadcast` does the same for every member of a group and returns how many it reached. Pass a matcher to pick out some of them.

```ts twoslash
import { ChannelGroup, type Channel } from '@netifyjs/netify'

declare const room: ChannelGroup
declare const sender: Channel
// ---cut---
const line = new TextEncoder().encode('Someone joined\n')
const reached = room.broadcast(line, ChannelGroup.except(sender))
```

If members have different encoders, `room.writeAndFlush(message)` sends the message through each member's pipeline and encodes it once per channel.

## Closing

```ts twoslash
import { type Channel } from '@netifyjs/netify'

declare const channel: Channel
// ---cut---
channel.writeAndFlush(new TextEncoder().encode('Bye\n'))
await channel.close()
```

`close()` stops reading, sends what's queued, ends the socket, fires `channelInactive` and then settles. The goodbye above still goes out, even with no wait before the close. If the queue hasn't emptied after `closeTimeout` (5 seconds by default), the socket is cut anyway. `abort()` drops whatever's queued and ends the socket straight away.

Both settle together with `channel.closed` once `channelInactive` has run, and it's the same when the client hangs up first. Closing never calls `handlerRemoved`, so put cleanup in `channelInactive`.

## Next

- [Handlers](/guide/handlers), with every callback and the async pattern in detail
- [Changing a pipeline while it runs](/guide/pipeline)
