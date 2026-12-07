---
title: UDP server in Bun
description: 'Send and receive UDP datagrams in Bun with DatagramBootstrap. Replies, connected sockets, sending to many players, broadcast and multicast.'
---

# UDP

UDP sends single packets (datagrams) with no connection behind them. A packet can go missing or turn up out of order, and nothing tells you. In return there's no handshake and no waiting for a lost packet to be sent again. It suits server discovery, metrics, and position updates where the next packet replaces the last one anyway. If your messages have to arrive, or arrive in order, don't write your own acknowledgements. [Reliable UDP](/transports/reliable) already does it.

`DatagramBootstrap` opens one socket with one channel. Since there are no connections to accept, every packet in or out goes through that channel's pipeline as a `DatagramPacket`.

## A server

```ts twoslash
import {
  DatagramBootstrap,
  DatagramPacket,
  InboundHandlerAdapter,
  type DatagramChannel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Answers each packet with the time
 * @class
 */
class TimeHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Replies to whoever sent the packet
   * @param context where the reply goes
   * @param message the packet that arrived
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof DatagramPacket)) return

    context.writeAndFlush(message.reply(new Date().toISOString()))
  }
}

const server = await new DatagramBootstrap()
  .handler((channel: DatagramChannel): void => {
    channel.pipeline.addLast<TimeHandler>('time', new TimeHandler())
  })
  .bind({ hostname: '127.0.0.1', port: 9000 })

console.log(`UDP on port ${String(server.localAddress.port)}`)
```

Every packet knows its `sender`, and `reply` builds a new packet addressed back to it. To build one yourself, pass the content and a recipient, as in `new DatagramPacket('hi', { hostname, port })`. The content can be a string, a `Uint8Array` or a `ByteBuf`.

Bun hands over packets in bursts, and `channelReadComplete` runs once after each burst. A busy server answers faster if it writes replies in `channelRead` and flushes once in `channelReadComplete`, since the whole burst then goes back in one `sendMany` call. A flush inside `channelRead` sends that reply on its own.

A socket made with `bind` talks to anyone, so each packet you write needs a recipient. Leave it out and `exceptionCaught` gets `Recipient is missing`.

## A client

A client usually talks to one server. `connect` ties the socket to that peer, and after that your packets can leave out the recipient.

```ts twoslash
import {
  DatagramBootstrap,
  DatagramPacket,
  LoggingHandler,
  type DatagramChannel,
} from '@netifyjs/netify'

const channel = await new DatagramBootstrap()
  .handler((child: DatagramChannel): void => {
    child.pipeline.addLast<LoggingHandler>('log', new LoggingHandler())
  })
  .connect({ remoteHostname: '127.0.0.1', remotePort: 9000 })

channel.writeAndFlush(new DatagramPacket('time?'))
```

The address fields for `bind` and `connect` are listed under [Datagrams](/reference/options#datagrams). For the channel's methods, see [`DatagramChannel`](/reference/api#datagramchannel).

## Sending to many players

A game server often sends a packet to every player on each tick. You don't need to batch these yourself. Any packets you flush in the same turn of the event loop go to Bun together in one `sendMany` call, up to 1024 at a time, whether you flush once at the end of the tick or after every packet. On the fan-out benchmark, sending 8 packets to each of 1000 sockets per tick ran at about 225,000 deliveries a second either way. Before flushes were grouped like this, a flush per packet managed about 150,000.

```ts twoslash
import {
  DatagramPacket,
  type DatagramChannel,
  type PacketAddress,
} from '@netifyjs/netify'

/**
 * Sends each player their own update
 * @class
 */
export class Broadcaster {
  /**
   * The UDP channel
   */
  private readonly channel: DatagramChannel

  /**
   * Takes the channel
   * @param channel the UDP channel
   */
  public constructor(channel: DatagramChannel) {
    this.channel = channel
  }

  /**
   * Queues every update, then flushes them in one go
   * @param players where each update goes
   * @param state what each one gets
   */
  public tick(players: readonly PacketAddress[], state: string): void {
    for (const player of players) {
      this.channel.write(new DatagramPacket(state, player))
    }

    this.channel.flush()
  }
}
```

When everyone gets the same bytes, `channel.sendMany(content, recipients)` hands them straight to Bun without going through the pipeline, and returns how many packets went out. It only works on a bound socket.

Packets wait in the channel until Bun sends them. If more than `maxPendingBytes` are waiting, new packets are dropped (the socket stays open) and `channel.droppedPackets` counts them, along with any sends that failed.

Sending to a port nobody's listening on can come back as connection refused. On UDP, Netify ignores it and sends the remaining packets in the batch. It never reaches `exceptionCaught`.

## Broadcast and multicast

To find a server on a LAN, broadcast one packet to every machine on the local network. Call `setBroadcast(true)` before the first send.

```ts twoslash
import {
  DatagramBootstrap,
  DatagramPacket,
  LoggingHandler,
  type DatagramChannel,
} from '@netifyjs/netify'

const channel = await new DatagramBootstrap()
  .handler((child: DatagramChannel): void => {
    child.pipeline.addLast<LoggingHandler>('log', new LoggingHandler())
  })
  .bind()

channel.setBroadcast(true)
channel.writeAndFlush(
  new DatagramPacket('anyone there?', {
    hostname: '255.255.255.255',
    port: 9000,
  }),
)
```

Multicast is the opt-in version, where only machines that joined a group address get the packet. Bind to the group's port and call `channel.joinGroup('239.1.2.3')`. The OS picks the network interface unless you pass one as the second argument, and `setTtl(1)` keeps your own sends from leaving the local network.

## Before you ship

### Reads can't be paused

Bun has no way to pause reads on a UDP socket. Packets keep arriving however far behind your pipeline falls, and it's up to your handlers to drop work when they're overloaded. When a handler calls `pauseReads()` for [async work](/guide/handlers#async-work), packets that arrive in the meantime wait in the channel. Once they pass `maxBacklogBytes` (1 MiB by default), the channel fails with `Read backlog is full` and closes the socket. Keep those pauses short.

### Packet size

Netify doesn't split large payloads into several packets. Keep each one under about 1200 bytes and it'll fit the largest packet size (the path MTU) on nearly every network.

### The receive buffer

All the packets for a server socket land in one kernel buffer until your code reads them. On Linux that buffer defaults to about 200 KB, and a few hundred busy clients can fill it between two reads. Whatever doesn't fit gets dropped by the kernel. You can ask for a bigger one when you bind:

```ts twoslash
import { DatagramBootstrap, type DatagramChannel } from '@netifyjs/netify'

declare const setup: (channel: DatagramChannel) => void
// ---cut---
await new DatagramBootstrap()
  .handler(setup)
  .bind({ port: 9000, receiveBufferSize: 4 * 1024 * 1024 })
```

Linux caps the size at `net.core.rmem_max`, so raise that on the host too. If the system gives you less than you asked for, the channel's logger gets `Socket buffer is smaller than asked`. To see whether the kernel is dropping packets, run `grep Udp: /proc/net/snmp` and look at `RcvbufErrors`.

## Next

- [Reliable UDP](/transports/reliable) when packets have to arrive
- [Game servers](/scaling/games) for a tick loop that sends to many players
