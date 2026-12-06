---
title: How Netify works
description: "What happens between Bun's socket and your handler. Channels, pipelines, synchronous handlers, writes, flushes and closing."
---

# How it works

You can skip this page and still build a server. Read it when you want to know why the API looks the way it does, or where the time goes.

## The pipeline

Each connection is a `Channel` with its own `Pipeline`. Here's the one from [Your first server](./first-server#lines-of-text):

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

Bytes enter at the head and move towards the tail. An inbound handler passes an event on with a `fire` method on its context, like `context.fireChannelRead(line)`. Skip the call and the event stops there. A decoder is an inbound handler that takes one type and fires another. Writes and closes go from the tail back to the head, which turns them into socket writes.

A handler sees the pipeline through its `HandlerContext`, and where a write starts matters. `context.write` starts at the current handler and only passes the outbound handlers between it and the head. `channel.write` starts at the tail and passes all of them. Handlers mostly use `context.write`, which is why encoders go before the handlers that rely on them. Add one after and your writes skip it.

When you add a handler, Netify records which callbacks it overrides and events skip the rest. The adapters' pass through methods never run and cost nothing.

### Errors

If a handler throws, or a promise it returned rejects, the error goes to `exceptionCaught`, starting at that handler and moving towards the tail until one overrides it. Errors thrown by an outbound `write`, `flush` or `close` end up there too. Unhandled errors get logged as a warning and the connection stays open. A peer that resets the connection is the exception. Netify logs that at debug level and closes the channel. Give the last handler in each pipeline an `exceptionCaught` and decide there whether to close.

## Handlers run synchronously

Netify calls handlers the way Netty does. Bun hands the channel a chunk of bytes, the channel runs it through the pipeline, and every handler method has returned before the next chunk goes in. Two messages from one client never run at once, and nothing is awaited between one handler and the next.

An inbound method may return a promise. Netify doesn't wait for it. It only catches a rejection and passes it to `exceptionCaught`. Once your method returns, the next message can arrive, even if your async work hasn't finished. [Async work](/guide/handlers#async-work) shows how to hold later messages back until it has.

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

`pauseReads` runs before the first `await`, while the read is still going. The next line from this client waits until `resumeReads`, and other channels carry on meanwhile. Pauses are counted, which lets two handlers pause the same channel without stepping on each other.

While reads are paused the socket stops reading where Bun allows it, and TCP flow control slows the client down. Anything that still arrives waits in a backlog, in order. If the backlog passes `maxBacklogBytes` (1 MiB by default) the channel fails with `Read backlog is full` and closes. A decoder that has already split a chunk into several frames keeps the rest back and hands them on after the resume.

The setup function is synchronous too. The pipeline is complete before `channelActive` or the first `channelRead`.

## Writing

`write`, `flush` and `writeAndFlush` return nothing. A write runs through the outbound handlers and lands in the channel's outbound buffer. A flush marks the buffer to go out, and Netify sends it in one system call a little later.

- A flush during the channel's own read goes out once the read is done, after `channelReadComplete`.
- A flush from anywhere else, like a timer or another channel's read, goes out at the end of the current turn.

If a socket chunk holds fifty messages and the handler answers each one with `writeAndFlush`, the fifty replies still leave in one write. You don't need to batch by hand. A write with no flush stays in the buffer until something flushes it. Set `flushDelay` on the channel and flushes wait that many milliseconds to go out together.

Small writes are copied into a staging slab shared by every channel. Big ones are queued by reference, which means you shouldn't change a `Uint8Array` after writing it. A `ByteBuf` you write counts as borrowed, and Netify copies it if it's still waiting when the read ends. You can write a pooled frame straight back without retaining it.

A write that reaches the socket end of the pipeline as something other than bytes, like a string with no encoder in front of it, throws `Message type is not supported` into `exceptionCaught`.

### Waiting for the socket

Writes don't hand back promises. When you need to know the bytes went out, ask the channel.

```ts twoslash
import { type Channel } from '@netifyjs/netify'

declare const channel: Channel
// ---cut---
channel.writeAndFlush(new TextEncoder().encode('Saved\n'))
await channel.flushed()
```

`flushed()` settles once everything written so far is on the socket. Calls that wait for the same point share one promise. It rejects if the channel closes first. Being on the socket means Bun has taken the bytes. The peer may not have read them yet.

### Backpressure

If you send faster than the client reads, bytes pile up. Past the high water mark (64 KiB by default) `channel.isWritable` goes false and `channelWritabilityChanged` fires. Below the low water mark (32 KiB) it goes true again. When you stream a lot of data, stop while `isWritable` is false, or wait for `writable()`.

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

Writes still queue past the high water mark. Past `maxPendingBytes` (4 MiB by default) the channel gives up on the reader. It raises a `QueueFullError`, passes it to `exceptionCaught` and closes the connection without sending the rest. The defaults are in [Options](/reference/options#channeloptions).

### Broadcasting

`channel.send(bytes)` takes bytes that are already encoded, skips the handlers and puts them straight in the outbound buffer, then flushes. Encode a message once and send the same array to every channel that needs it. Each channel queues a reference, and none of them copies it. The bytes go out as they are, which means they need any framing your encoders would add, like a length prefix. Don't change the array after you've sent it.

`ChannelGroup.broadcast` does this for every member and says how many it reached. A matcher picks some of them.

```ts twoslash
import { ChannelGroup, type Channel } from '@netifyjs/netify'

declare const room: ChannelGroup
declare const sender: Channel
// ---cut---
const line = new TextEncoder().encode('Someone joined\n')
const reached = room.broadcast(line, ChannelGroup.except(sender))
```

`room.writeAndFlush(message)` sends a message through each member's pipeline instead, which encodes it once per channel. That's the one to use when members have different encoders.

## Closing

```ts twoslash
import { type Channel } from '@netifyjs/netify'

declare const channel: Channel
// ---cut---
channel.writeAndFlush(new TextEncoder().encode('Bye\n'))
await channel.close()
```

`close()` is graceful. It stops reading, sends what's queued, ends the socket and fires `channelInactive`, then settles. The goodbye above goes out first, with no wait needed before the close. If the queue hasn't emptied after `closeTimeout` (5 seconds by default), the socket is cut anyway. `abort()` drops whatever's queued and ends the socket straight away.

Both settle together with `channel.closed`, after `channelInactive` has run. It works the same when the client hangs up first. Put cleanup in `channelInactive`, since closing never calls `handlerRemoved`.
