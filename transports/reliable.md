---
title: Reliable UDP for games
description: 'Reliable UDP on Bun and Node.js with acks, resends, ordering and fragmentation. Lanes keep chat reliable while position updates skip the resends.'
---

# Reliable UDP

Reliable UDP adds connections, acks, resends, ordering and fragmentation to a [DatagramChannel](/transports/udp). Each connection has lanes, each with its own delivery guarantee. Chat can wait for a resend while positions keep flowing.

If everything has to arrive in order, [TCP](/transports/tcp) is simpler. Browsers can't send UDP, so a browser game needs [WebSocket](/transports/websocket).

## A server and a client

::: code-group

```ts twoslash [server.ts]
import {
  InboundHandlerAdapter,
  PeerConnected,
  PeerDisconnected,
  ReliableBootstrap,
  ReliableMessage,
  type DatagramChannel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Echoes chat and logs positions
 * @class
 */
class GameHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Handles a message from a player
   * @param context unused
   * @param message a message from a player
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof ReliableMessage)) return

    if (message.lane === 0) message.reply(`echo: ${message.content.toString()}`)
    else console.log(`position ${message.content.toString()}`)
  }

  /**
   * Greets players and notes when they leave
   * @param context unused
   * @param event a peer event
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (event instanceof PeerConnected) event.peer.send(0, 'welcome')
    if (event instanceof PeerDisconnected) console.log(`left: ${event.reason}`)
  }
}

const server = await new ReliableBootstrap()
  .options({
    lanes: [
      { delivery: 'reliable-ordered' },
      { delivery: 'unreliable-sequenced' },
    ],
  })
  .handler((channel: DatagramChannel): void => {
    channel.pipeline.addLast<GameHandler>('game', new GameHandler())
  })
  .bind({ hostname: '0.0.0.0', port: 7777 })

console.log(`${String(server.handler.peers.size)} players`)
```

```ts twoslash [client.ts]
import {
  InboundHandlerAdapter,
  ReliableBootstrap,
  ReliableMessage,
  type DatagramChannel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Prints what the server sends
 * @class
 */
class PrintHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Prints the text
   * @param context unused
   * @param message a message from the server
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (message instanceof ReliableMessage) {
      console.log(`server says ${message.content.toString()}`)
    }
  }
}

const { channel, peer } = await new ReliableBootstrap()
  .options({
    lanes: [
      { delivery: 'reliable-ordered' },
      { delivery: 'unreliable-sequenced' },
    ],
  })
  .handler((child: DatagramChannel): void => {
    child.pipeline.addLast<PrintHandler>('print', new PrintHandler())
  })
  .connect({ hostname: '127.0.0.1', port: 7777 })

peer.send(0, 'hello')
peer.send(1, '10,20')

console.log(`rtt ${peer.rtt.toFixed(1)} ms`)
await channel.close()
```

:::

Messages arrive as a `ReliableMessage` with its `peer`, `lane` and `content`. Send with `peer.send(lane, content)` or answer on the same lane with `message.reply(content)`. On the client, `connect` resolves after the handshake and gives you the server as a peer.

Joins and leaves arrive as `PeerConnected` and `PeerDisconnected` user events. The disconnect has a `reason`:

| Reason      | What happened                                                       |
| ----------- | ------------------------------------------------------------------- |
| `'closed'`  | The other side hung up, or reconnected from the same address        |
| `'timeout'` | Nothing heard for `timeout` ms, or `peer.finish()` ran out of time  |
| `'resends'` | A message ran out of resends, often from mismatched lanes or limits |
| `'local'`   | This side hung up, or couldn't build its packets                    |

`peer.close()` sends what's queued once more and hangs up without waiting for acks. `peer.finish()` waits until the other side has acked everything, for 5 seconds at most. Pass your own limit in milliseconds, like `peer.finish(1000)`. When nothing gets through, resends back off, doubling up to a second apart. They count against `maxSendRate`.

Each peer has a `data` field for your own things, like a player id.

::: warning
Both ends must list the same lanes in the same order. Otherwise messages arrive with the wrong guarantee.
:::

## Lanes

The default is `reliable-ordered` on lane 0 and `unreliable` on lane 1. You can have up to 127 lanes, and a loss on one never holds up another.

| Delivery               | Arrives | Order                  | Good for                      |
| ---------------------- | ------- | ---------------------- | ----------------------------- |
| `reliable-ordered`     | Always  | Sent order             | Chat, inventory, RPCs         |
| `reliable-unordered`   | Always  | As it comes            | Asset loading, one-off events |
| `unreliable-sequenced` | Maybe   | Older ones are dropped | Positions, input              |
| `unreliable`           | Maybe   | As it comes            | Effects, voice                |

Reliable lanes split big messages into fragments. An unreliable message has to fit in one packet: 1179 bytes of payload with the default MTU, or 1155 with encryption.

`send` doesn't copy your buffer, so leave it alone once sent. If `send` can't take a message it throws a `RangeError`, usually `Message is too large` or `Send queue is full`. A full queue is a `SendQueueFullError`, so you can tell it apart with `instanceof`. A lane is full at `maxQueuedBytes`, counting each message as its payload plus 64 bytes.

Each lane can override `maxQueuedBytes`, `maxResends` and `priority` (0 by default). Higher-priority lanes pack first into outgoing datagrams, so critical control or RPC traffic can go ahead of bulk updates.

```ts twoslash
import { ReliableBootstrap } from '@netifyjs/netify'

await new ReliableBootstrap()
  .options({
    lanes: [
      {
        delivery: 'reliable-ordered',
        priority: 10,
        maxQueuedBytes: 512 * 1024,
        maxResends: 32,
      },
      {
        delivery: 'unreliable-sequenced',
        priority: 0,
        maxQueuedBytes: 64 * 1024,
      },
    ],
  })
  .bind({ port: 7777 })
```

## Encryption

Set `encryption: true` on both ends for AES-256-GCM, with keys agreed over X25519. Replayed packets and anything more than 2048 packets late are dropped. Forged packets are dropped too, and the peer stays connected. Set `maxAuthFailures` to disconnect it after that many.

The server makes a fresh key pair each start, so a client can't spot someone in the middle. Give the server a fixed key pair and pin its public key on the client.

::: code-group

```ts twoslash [keys.ts]
import { ReliableHandler } from '@netifyjs/netify'

const keys = ReliableHandler.generateKeyPair()

await Bun.write('server.key', keys.privateKey)
await Bun.write('server.pub', keys.publicKey)
```

```ts twoslash [server.ts]
import { ReliableBootstrap } from '@netifyjs/netify'

const server = await new ReliableBootstrap()
  .options({
    encryption: {
      keyPair: {
        /**
         * Safe to hand out
         */
        publicKey: await Bun.file('server.pub').bytes(),
        /**
         * Keep it secret
         */
        privateKey: await Bun.file('server.key').bytes(),
      },
    },
  })
  .bind({ port: 7777 })
```

```ts twoslash [client.ts]
import { ReliableBootstrap } from '@netifyjs/netify'

const { peer } = await new ReliableBootstrap()
  .options({
    encryption: { serverPublicKey: await Bun.file('server.pub').bytes() },
  })
  .connect({ hostname: '127.0.0.1', port: 7777 })

peer.send(0, 'secret')
```

:::

If only one end has encryption on, `connect` rejects with `Encryption does not match`. A wrong pinned key gives `Server key does not match`. Encryption adds 24 bytes to each packet, taken off the MTU.

## Testing with bad networks

`simulate` drops, delays and duplicates the packets this end sends. Turn it on in a test client.

```ts twoslash
import { ReliableBootstrap } from '@netifyjs/netify'

const { peer } = await new ReliableBootstrap()
  .options({
    simulate: { loss: 0.1, latency: 40, jitter: 20, duplicate: 0.01 },
  })
  .connect({ hostname: '127.0.0.1', port: 7777 })

for (let index = 0; index < 100; index++) peer.send(0, String(index))
```

`jitter` adds a random delay on top of `latency`, which also reorders packets.

::: warning
Keep `simulate` out of production. It hits handshake packets too and can make connects slow or fail.
:::

## Options

Most games set `lanes` and leave everything else at its default.

### More than one core

Pass `threads: 4` to `bind` to move the sockets onto four other threads. Acks and resends stay on yours. See [Connection threads](/scaling/workers#connection-threads).

### Slow connections

With `congestion` on, each peer starts with 64 messages in flight instead of the full `window` of 1024. The window grows on every ack and halves on each loss. `maxSendRate` caps the bytes per second sent to each peer.

### Admission and rate limits

On public servers, you can filter remote addresses before issuing cookies and cap packet rates:

- `admit`: `(address: string) => boolean` checked on incoming handshake requests before sending a challenge cookie
- `maxPacketsPerSecond`: inbound data packets per second allowed per peer, `0` for unlimited
- `maxChallengesPerSecond`: outbound stateless challenge packets per second across all peers, `0` for unlimited

```ts twoslash
import { ReliableBootstrap } from '@netifyjs/netify'

const blocked = new Set<string>(['203.0.113.10'])

await new ReliableBootstrap()
  .options({
    admit: (address: string): boolean => !blocked.has(address),
    maxPacketsPerSecond: 120,
    maxChallengesPerSecond: 500,
  })
  .bind({ port: 7777 })
```

### Pacing

Big sends are paced. A peer starts with a little reliable data in flight and raises it while each step gets more through. Then it holds and probes a little higher every few round trips.

Heavy loss, or loss with a rising round trip time, halves it. Occasional random loss doesn't. Packets far out of order are acked one at a time. The first burst on a new connection, or after a quiet spell, is at most 32 packets. Set `pacing: false` to turn it off.

### Agreeing limits

Both sides use the smaller `window`, `mtu` and `maxMessageSize` of the two. Lanes have to match exactly. If they don't, the server also gets `Lanes do not match` in `exceptionCaught`.

A refused `connect` rejects at once with one of these:

- `Server is full`
- `Encryption does not match`
- `Lanes do not match`
- `Protocol version does not match`
- `Key was refused`
- `Connection was refused`

### MTU

Leave `mtu` at 1200 unless you control the whole network. It fits the IPv6 minimum of 1280 with room for tunnel headers. Bun can't set the "don't fragment" bit, so Netify can't probe for the real limit.

A message can have at most 255 fragments. If you lower `mtu`, lower `maxMessageSize` too, or sends throw `Message size needs too many fragments`.

### Stats

`peer.snapshot()` gives you numbers for one peer:

- resends
- packets and bytes in each direction
- messages queued and in flight
- round trip time and the current window

`handler.snapshot()` has totals across peers, plus refused handshakes and dropped packets.

Every default is in [`ReliableOptions`](/reference/options#reliableoptions). On your own `DatagramBootstrap`, add `new ReliableHandler({ role, server })` to the pipeline. See the [API reference](/reference/api#reliablehandler).

## How it works

### Packets and acks

Each data packet has a 13 byte header: a session id, a 16 bit sequence number and an ack field covering the last 33 packets from the other side. Every packet repeats it, so a lost ack is covered by the next. Messages from all lanes are packed into one packet up to the MTU, with 8 bytes of header each. Resends go first.

### Resends

The resend timeout is the smoothed round trip time plus four times its variation, as in RFC 6298, kept between 30 ms and 1 second. A packet is resent at once if three later ones have been acked. A lone ack waits up to `ackDelay` ms for a message to ride on. After `keepalive` ms of silence, an empty packet goes out.

### The handshake

The handshake uses a stateless cookie, like a TCP SYN cookie. The client sends a connect request padded to 64 bytes. The server replies with an HMAC of the client's address and the time, and stores nothing. It creates a peer only when the cookie comes back within 30 seconds. Forged source addresses never see the cookie, and no reply is bigger than its request.

## Next

- [Game servers](/scaling/games) for a tick loop built on top
- [Safety limits](/scaling/safety) before you open the port to the internet
