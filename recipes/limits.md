---
title: Rate limits
description: 'Limit how many messages each connection sends, how many connections the server takes and how big a frame can be.'
---

# Rate limits

This server limits messages per second for each connection, connections per server and per address, and the size of one message.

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

Add your decoders and game handlers after `limit`. They only see messages that passed all three checks.

## Messages per second

`MessageLimit` is a token bucket. Each connection starts with 40 tokens and earns 20 a second, up to 40. A message costs one. A client sending under 20 a second never runs out and can burst 40. A client that keeps sending faster gets closed.

It sits straight after the framer, where it counts whole messages before anything expensive runs. Create one per connection inside the setup function.

If players can trip the limit by accident, drop the message instead and only close after a while over the limit. To limit one kind of message more tightly, like chat, put the same check in its handler with a smaller rate.

It works the same on a `WebSocketBootstrap` pipeline.

## Connections

`maxConnections` caps open connections on the server and `maxConnectionsPerAddress` caps them per IP address. A socket past either is closed before your setup function runs.

Give the per address limit some room. Everyone behind one router or carrier NAT shares an address. Both limits count per process, so a [cluster](/scaling/clustering) of four workers takes four times as many.

`WebSocketBootstrap` takes the same two options and answers with a `503` or a `429` before the upgrade.

## Message size

`maxFrameLength` is the biggest message the framer accepts, length field included. Over it, the framer raises `Frame is too large` and closes the connection without waiting for the body.

Each framer has its own version of this setting:

| Framer                         | Setting                              |
| ------------------------------ | ------------------------------------ |
| `LengthFieldBasedFrameDecoder` | `maxFrameLength`                     |
| `LineBasedFrameDecoder`        | `maxLength`                          |
| `WebSocketBootstrap`           | `maxPayloadLength`, 1 MiB by default |

## Traffic shaping

`ChannelTrafficShapingHandler` slows a client down by bytes a second. Over `readLimit` it pauses reads on the socket. Writes over `writeLimit` wait and go out in order. No single wait lasts longer than `maxDelay`, 15 seconds by default.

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

It goes first, where reads are still raw bytes. It stops one client hogging bandwidth but not a flood of tiny messages, which is `MessageLimit`'s job. Writes made with `channel.send` or `ChannelGroup.broadcast` aren't shaped. `GlobalTrafficShapingHandler` shares one limit across every connection, and [Safety limits](/scaling/safety#rate-limits) has an example with both.

## Next

- [Safety limits](/scaling/safety) lists every buffer limit and timeout worth setting before going live.
- [Spot dead connections](/recipes/heartbeats) closes the clients that send too little.
- [Send JSON messages](/recipes/json) adds a decoder after the limit.
