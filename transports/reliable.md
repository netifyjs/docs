---
title: Reliable UDP for games
description: 'Reliable UDP in Bun with acks, resends, ordering and fragmentation. Lanes keep chat reliable while position updates skip the resends.'
---

# Reliable UDP

Pick reliable UDP when a game sends fast-changing state, like player positions, alongside messages that must arrive, like chat or a purchase. On TCP, one lost packet holds up everything behind it, including the position update that would have replaced it anyway. With reliable UDP each kind of message gets the guarantee it needs, and chat can wait for its resend while positions keep flowing past it.

If everything you send has to arrive in order, [TCP](/transports/tcp) is simpler. Browsers can't send UDP at all, so a browser game needs [WebSocket](/transports/websocket).

It's a layer on top of a [DatagramChannel](/transports/udp) that adds connections, acknowledgements (acks), resends, ordering and splitting of large messages. Each connection is split into lanes, and every lane has its own delivery guarantee.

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

`ReliableBootstrap` puts a `ReliableHandler` in front of your own handlers. Each message reaches them as a `ReliableMessage`, which carries the `peer` it came from, the `lane` it was sent on and its `content`. You send with `peer.send(lane, content)`, or answer on the same lane with `message.reply(content)`. On the client, `connect` resolves once the handshake is done and gives you the server as a peer.

When a player joins or leaves, your handlers get a `PeerConnected` or `PeerDisconnected` user event. The disconnect comes with a `reason`:

- `'closed'`: the other side hung up, or reconnected from the same address
- `'timeout'`: nothing heard for `timeout` ms, which is how a dead connection usually ends
- `'resends'`: a message ran out of resends, usually because the two ends disagree on lanes or limits
- `'local'`: you called `peer.close()`

`peer.close()` sends whatever's queued one more time and hangs up without waiting for acks. When nothing's getting through at all, resends back off, doubling the gap each time up to a second apart, and they count against `maxSendRate` like any other send.

Each peer also has a `data` field where you can keep your own things, like a player id.

::: warning
Both ends must list the same lanes in the same order. A lane goes over the wire as a plain number, and if the two sides disagree, messages arrive with the wrong guarantee.
:::

## Lanes

Without a `lanes` option you get `reliable-ordered` on lane 0 and `unreliable` on lane 1. You can have up to 127 lanes, and a loss on one never holds up another.

| Delivery               | Arrives | Order                  | Good for                      |
| ---------------------- | ------- | ---------------------- | ----------------------------- |
| `reliable-ordered`     | Always  | Sent order             | Chat, inventory, RPCs         |
| `reliable-unordered`   | Always  | As it comes            | Asset loading, one-off events |
| `unreliable-sequenced` | Maybe   | Older ones are dropped | Positions, input              |
| `unreliable`           | Maybe   | As it comes            | Effects, voice                |

On reliable lanes, a big message is split into fragments and put back together at the other end. Unreliable lanes don't bother (one lost fragment would lose the whole message anyway), and an unreliable message has to fit in one packet: 1179 bytes of payload with the default MTU (the largest packet Netify will send), or 1155 with encryption.

`send` doesn't copy your buffer, and a reliable message may be resent from it later, so leave a buffer alone once you've sent it. When `send` can't take a message, it throws a `RangeError`. Usually that's `Message is too large`, or `Send queue is full` because the lane already has `maxQueuedBytes` waiting. Each queued message counts as its payload plus 64 bytes.

## Encryption

Set `encryption: true` on both ends and every data packet is encrypted with AES-256-GCM. The two ends agree on keys over X25519 during the handshake, and Netify drops replayed packets along with anything more than 2048 packets late.

That stops anyone reading the traffic. But because the server makes a fresh key pair each time it starts, a client has no way to tell the real server from someone sitting in the middle. To close that gap, give the server a fixed key pair and pin its public key on the client.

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

When one end has encryption on and the other doesn't, `connect` rejects straight away with `Encryption does not match`. When the server's key isn't the one you pinned, it rejects with `Server key does not match`. Encryption adds 24 bytes to each packet, and Netify takes that off the MTU when it packs messages.

## Testing with bad networks

Your game will feel fine on localhost and very different on a phone on a train. The `simulate` option drops, delays and duplicates the packets this end sends. Turn it on in a test client to try a poor connection.

```ts twoslash
import { ReliableBootstrap } from '@netifyjs/netify'

const { peer } = await new ReliableBootstrap()
  .options({
    simulate: { loss: 0.1, latency: 40, jitter: 20, duplicate: 0.01 },
  })
  .connect({ hostname: '127.0.0.1', port: 7777 })

for (let index = 0; index < 100; index++) peer.send(0, String(index))
```

`jitter` adds a random delay on top of `latency`, and packets end up arriving out of order too.

::: warning
Keep `simulate` out of production. It affects handshake packets too, and a lossy setting makes connects slow or makes them fail.
:::

## Options

Most games set `lanes` and leave everything else at its default.

### Slow connections

Players on home broadband or mobile data can't take as much as a data centre link. Turn on `congestion` and each peer starts with 64 messages in flight rather than the full `window` of 1024. The window then grows on every ack and halves whenever a packet is lost. If you know roughly what your clients can handle, `maxSendRate` caps the bytes per second sent to each peer.

### Pacing

Big sends are paced. A peer starts with a small amount of reliable data in flight and grows it as acks come back, which stops a burst from overrunning the other end's receive buffer. On a 12 MB transfer over loopback, pacing cut the resends from about 27,000 to a few hundred.

Pacing tries to send as much as the path can deliver and no more. It keeps raising the amount in flight while each increase gets more data through, then holds there and tries a little more every few round trips. It only backs off when packets are being lost. Heavy loss, or loss alongside a rising round trip time, halves it, but occasional random loss doesn't. Packets that arrive far out of order are acked one at a time, which keeps heavy reordering from looking like loss. The first burst on a new connection, or after a quiet spell, is at most 32 packets. Set `pacing: false` to turn it off.

### Agreeing limits

During the handshake each side sends its `window`, `mtu` and `maxMessageSize`, and both use the smaller value of each. Lanes have to match exactly. If they don't, `connect` rejects with `Lanes do not match` and the server gets the same error in `exceptionCaught`. A client on an older protocol version gets `Protocol version does not match`.

When a server turns a client away, it says why, and `connect` rejects at once with one of these:

- `Server is full`
- `Encryption does not match`
- `Lanes do not match`
- `Protocol version does not match`
- `Key was refused`
- `Connection was refused`

### MTU

Leave `mtu` at 1200 unless you control the whole network, like a LAN or a data centre. That size fits inside the IPv6 minimum of 1280 bytes with room for tunnel headers. Bun's UDP sockets can't set the "don't fragment" bit, and without it there's no way to probe for the real limit. If you lower `mtu`, lower `maxMessageSize` with it, because a message can have at most 255 fragments and going over throws `Message size needs too many fragments`.

### Stats

`peer.snapshot()` gives you numbers for one peer:

- resends
- packets and bytes in each direction
- messages queued and in flight
- round trip time and the current window

`handler.snapshot()` has the totals across peers, including handshakes refused and packets dropped as malformed, replayed or stale.

Every setting and default is listed in [`ReliableOptions`](/reference/options#reliableoptions). To run the protocol on a `DatagramBootstrap` you've set up yourself, add `new ReliableHandler({ role, server })` to its pipeline, as described in the [API reference](/reference/api#reliablehandler).

## How it works

You don't need any of this to use reliable UDP, but it helps when you're reading a packet capture or tuning options.

### Packets and acks

Each data packet has a 13 byte header holding a session id, a 16 bit sequence number and an ack field that covers the last 33 packets from the other side. Because every packet repeats that field, a lost ack doesn't matter as long as a later packet gets through. Messages from all lanes are packed together into one packet up to the MTU, with 8 bytes of header each. Resends go in first, then new messages.

### Resends

A reliable message is resent after the smoothed round trip time plus four times its variation (the formula TCP uses, from RFC 6298). Netify keeps that between 30 ms and 1 second. If three later packets have been acked and one still hasn't, it's resent straight away. An ack with nothing else to send waits up to `ackDelay` ms in case a message comes along to carry it. And after `keepalive` ms of not sending anything, Netify sends an empty packet to keep the other side from timing out.

### The handshake

The handshake uses a stateless cookie, the same idea as a TCP SYN cookie. The client sends a connect request padded to 64 bytes. The server answers with an HMAC of the client's address and the current time, without storing anything, and only creates a peer when the client sends that cookie back within 30 seconds. Fake connects can't fill the peer table, because someone forging their source address never sees the cookie. And since no reply is ever bigger than the request behind it, the server can't be used to amplify an attack on someone else.

## Next

- [Game servers](/scaling/games) for a tick loop built on top
- [Safety limits](/scaling/safety) before you open the port to the internet
