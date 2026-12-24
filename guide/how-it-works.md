---
title: How Netify works
description: "What happens between Bun's socket and your handler. Channels, pipelines, synchronous handlers, writes, flushes and closing."
---

# How it works

You can build a server without reading this. It explains why the API looks the way it does.

## Channels and pipelines

A `Channel` is one open connection. Each channel has a pipeline, an ordered list of handlers. This is the one from [Your first server](/guide/first-server#lines-of-text):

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

| Direction | Starts at  | Moves      | Carries                                              |
| --------- | ---------- | ---------- | ---------------------------------------------------- |
| Inbound   | The socket | Head, tail | Data, `channelActive`, `channelInactive`             |
| Outbound  | Your code  | Tail, head | Writes, flushes and closes, turned into socket calls |

An inbound handler passes an event on with a `fire` method, like `context.fireChannelRead(line)`. If it doesn't, the event stops there. A decoder is an inbound handler that takes one type and fires another.

Netify notes which callbacks a handler overrides, and events skip the rest.

### Where a write starts

| Call            | Starts at           | Passes                                    |
| --------------- | ------------------- | ----------------------------------------- |
| `context.write` | The current handler | Outbound handlers between it and the head |
| `channel.write` | The tail            | Every outbound handler                    |

Handlers mostly write through `context`, so an encoder has to sit before the handlers that use it.

### Errors

A throw or a rejected promise goes to `exceptionCaught`, moving towards the tail until a handler overrides it. Errors from an outbound `write`, `flush` or `close` land there too.

An unhandled error is logged as a warning and the connection stays open. A peer reset is logged at debug level and closes the channel. Give the last handler in each pipeline an `exceptionCaught`.

## Handlers run synchronously

A chunk of bytes runs through the whole pipeline before the next one starts, as in Netty. Two messages from one client never run at once.

An inbound method can return a promise, but Netify doesn't wait for it. It only passes a rejection to `exceptionCaught`. If later messages need to wait, pause reads:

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

Call `pauseReads` before the first `await`. Pauses are counted, so two handlers can pause the same channel. There's more in [Async work](/guide/handlers#async-work).

While paused, TCP's flow control slows the client and anything that still arrives waits in a backlog. Past `maxBacklogBytes` (1 MiB) the channel fails with `Read backlog is full` and closes.

The setup function you pass to the bootstrap is synchronous too. The pipeline is complete before `channelActive` runs.

## Writing

`write`, `flush` and `writeAndFlush` return nothing. A write waits in the outbound buffer, and a flush sends everything there in one system call:

| Flushed from                | Goes out                          |
| --------------------------- | --------------------------------- |
| The channel's own read      | After `channelReadComplete`       |
| Anywhere else, like a timer | At the end of the event loop turn |

Fifty replies to one socket chunk leave in one write. Set `flushDelay` to hold flushes for that many milliseconds. `flushed()` waits as long, so write everything first and await it once.

Big writes are queued by reference, so don't change a `Uint8Array` after writing it. A `ByteBuf` is copied if it's still waiting when the read ends. A write that reaches the head as anything but bytes throws `Message type is not supported`.

### Waiting for the socket

```ts twoslash
import { type Channel } from '@netifyjs/netify'

declare const channel: Channel
// ---cut---
channel.writeAndFlush(new TextEncoder().encode('Saved\n'))
await channel.flushed()
```

`flushed()` settles once Bun has taken everything written so far, and rejects if the channel closes first.

### Backpressure

| Mark              | Default | What happens                                                        |
| ----------------- | ------- | ------------------------------------------------------------------- |
| High water        | 64 KiB  | `isWritable` turns false and `channelWritabilityChanged` fires      |
| Low water         | 32 KiB  | `isWritable` turns true again                                       |
| `maxPendingBytes` | 4 MiB   | A `QueueFullError` goes to `exceptionCaught` and the channel closes |

When you stream a lot, wait while the channel isn't writable:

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

All the defaults are in [Options](/reference/options#channeloptions).

### Broadcasting

`channel.send(bytes)` queues bytes you've already encoded, skipping the handlers. Encode once and send the same array to every channel. The bytes need any framing your encoders would add, and you mustn't change the array afterwards.

`ChannelGroup.broadcast` does that for a whole group and returns how many it reached:

```ts twoslash
import { type Channel } from '@netifyjs/netify'

declare const room: ChannelGroup
declare const sender: Channel
// ---cut---
import { ChannelGroup } from '@netifyjs/netify'

const line = new TextEncoder().encode('Someone joined\n')
const reached = room.broadcast(line, ChannelGroup.except(sender))
```

If members have different encoders, `room.writeAndFlush(message)` encodes once per channel.

## Closing

```ts twoslash
import { type Channel } from '@netifyjs/netify'

declare const channel: Channel
// ---cut---
channel.writeAndFlush(new TextEncoder().encode('Bye\n'))
await channel.close()
```

`close()` sends what's queued, ends the socket and fires `channelInactive`. The goodbye above still goes out. After `closeTimeout` (5 seconds) the socket is cut anyway, and `abort()` cuts it straight away.

`channel.closed` settles once `channelInactive` has run, whoever hung up. Closing never calls `handlerRemoved`, so put cleanup in `channelInactive`.

## Next

- [Handlers](/guide/handlers), with every callback and the async pattern in detail
- [Changing a pipeline while it runs](/guide/pipeline)
