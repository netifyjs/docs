---
title: Rate limits
description: 'Limit how many messages each connection sends, how many connections the server takes and how big a frame can be.'
---

# Rate limits

A client that sends a thousand messages a second, opens five hundred connections or announces a 1 GiB message can take the server down for everyone. The server below sets a limit for each: messages per second for each connection, connections per server and per address, and the size of a single message.

## The server

```ts twoslash
import {
  ConsoleLogger,
  InboundHandlerAdapter,
  LengthFieldBasedFrameDecoder,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const logger = new ConsoleLogger()

/**
 * Closes connections that send too many messages
 * @class
 */
export class MessageLimit extends InboundHandlerAdapter<unknown> {
  /**
   * Messages allowed per second
   */
  private readonly rate: number

  /**
   * Messages allowed in one go
   */
  private readonly burst: number

  /**
   * Messages that can come in right now
   */
  private tokens: number

  /**
   * When tokens were last topped up
   */
  private last: number

  /**
   * @param rate messages allowed per second
   * @param burst messages allowed in one go
   */
  public constructor(rate: number, burst: number) {
    super()

    this.rate = rate
    this.burst = burst
    this.tokens = burst
    this.last = performance.now()
  }

  /**
   * Lets the message through or hangs up
   * @param context where this handler sits
   * @param message one whole frame
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    const now = performance.now()
    const earned = ((now - this.last) / 1000) * this.rate
    this.tokens = Math.min(this.burst, this.tokens + earned)
    this.last = now

    if (this.tokens < 1) {
      logger.warn({ channel: context.channel.id }, 'Client sent too fast')
      void context.close()
      return
    }

    this.tokens -= 1
    context.fireChannelRead(message)
  }
}

await new ServerBootstrap()
  .options({ maxConnections: 5_000, maxConnectionsPerAddress: 16 })
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 1024,
          lengthFieldLength: 2,
          initialBytesToStrip: 2,
        }),
      )
      .addLast<MessageLimit>('limit', new MessageLimit(20, 40))
  })
  .bind({ port: 7000 })
```

Add your decoders and game handlers after `limit`, and each one only ever sees messages that made it through all three checks.

## Messages per second

`MessageLimit` is a token bucket. Each connection starts with 40 tokens and earns 20 more every second, up to 40. A message costs one token. A client sending steadily under 20 a second never runs out, and the bucket's size lets it send a burst of 40, like several inputs after a lag spike. A client that keeps sending faster drains the bucket and gets closed.

It sits straight after the framer. There it counts whole messages and runs before anything expensive like JSON parsing or a database lookup, and throwing away a flood costs very little.

Each connection needs its own `MessageLimit`, because the tokens belong to one client. Create it inside the setup function, as in the sample.

Closing is the strict choice. If your players can trip the limit by accident, drop the message and keep the connection, and only close once a client has been over the limit for a while. To limit one kind of message more tightly, like chat, put the same check in that message's handler with a smaller rate.

The handler works the same on a `WebSocketBootstrap` pipeline, where every WebSocket message is already one frame.

## Connections

`maxConnections` caps the open connections on the server and `maxConnectionsPerAddress` caps them per IP address. A socket past either limit is closed as soon as it arrives, before your setup function runs.

Give the per address limit some room. Everyone behind one home router, office or mobile carrier NAT shares an address, and a limit of 1 locks out the second person in the house. Both limits count per process, and a [cluster](/scaling/clustering) of four workers takes four times as many.

`WebSocketBootstrap` takes the same two options. Requests past them get a `503` or a `429` before the upgrade.

## Message size

`maxFrameLength` is the biggest message the framer accepts, length field included. The framer reads the length first, and if it's over the limit raises `Frame is too large` and closes the connection without waiting for the body. Set it to the largest message your protocol really sends.

Each framer has its own version of this setting:

| Framer                         | Setting                              |
| ------------------------------ | ------------------------------------ |
| `LengthFieldBasedFrameDecoder` | `maxFrameLength`                     |
| `LineBasedFrameDecoder`        | `maxLength`                          |
| `WebSocketBootstrap`           | `maxPayloadLength`, 1 MiB by default |

## Traffic shaping

`ChannelTrafficShapingHandler` works on bytes a second, and it slows a client down where `MessageLimit` would close it. When a client sends faster than `readLimit`, the handler pauses reads on its socket until it's back under. Writes over `writeLimit` wait and go out in order. No single wait lasts longer than `maxDelay`, 15 seconds by default.

```ts twoslash
import {
  ChannelTrafficShapingHandler,
  ServerBootstrap,
  type Channel,
} from '@netifyjs/netify'

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline.addFirst<ChannelTrafficShapingHandler>(
      'shaper',
      new ChannelTrafficShapingHandler({ readLimit: 16_000 }),
    )
  })
  .bind({ port: 7000 })
```

It goes first, where reads are still raw bytes. It's good at stopping one client hogging bandwidth (a file upload in the middle of a game, say), but it won't stop a flood of tiny messages. Leave those to `MessageLimit`. Writes made with `channel.send` or `ChannelGroup.broadcast` skip the pipeline and aren't shaped. `GlobalTrafficShapingHandler` shares one limit across every connection it's added to, and [Safety limits](/scaling/safety#rate-limits) has an example with both.

## Next

- [Safety limits](/scaling/safety) lists every buffer limit and timeout worth setting before going live.
- [Spot dead connections](/recipes/heartbeats) closes the clients that send too little.
- [Send JSON messages](/recipes/json) adds a decoder after the limit.
