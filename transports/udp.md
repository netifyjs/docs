---
title: UDP server in Bun
description: 'Send and receive UDP datagrams in Bun with DatagramBootstrap. Replies, connected sockets, sending to many players, broadcast and multicast.'
---

# UDP

`DatagramBootstrap` opens one socket with one channel. Every packet in or out goes through its pipeline as a `DatagramPacket`, and there are no connections to accept.

Plain UDP is good for discovery, metrics and protocols built to cope with loss. If messages have to arrive, or arrive in order, use [Reliable UDP](/transports/reliable) instead of writing your own acks.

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

Packets carry their `sender`, and `reply` builds a packet addressed back to it. To build one yourself, pass the content and a recipient: `new DatagramPacket('hi', { hostname, port })`. Content can be a string, a `Uint8Array` or a `ByteBuf`.

If you write a packet with no recipient on a bound socket, `exceptionCaught` gets `Recipient is missing`. Only a connected socket knows where to send it.

## A client

`connect` ties the socket to one peer, and packets can leave out the recipient.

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

The address fields for `bind` and `connect` are in [Datagrams](/reference/options#datagrams). The channel's methods are in [`DatagramChannel`](/reference/api#datagramchannel).

## Sending to many players

Packets you flush in the same turn of the event loop go to Bun together in one `sendMany` call, up to 1024 at a time. That holds whether you flush once at the end of a tick or after every packet. On the fan-out benchmark, 8 packets to each of 1000 sockets per tick ran at about 225,000 deliveries a second either way. Before flushes were grouped like that, a flush per packet ran at about 150,000.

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

If everyone gets the same bytes, `channel.sendMany(content, recipients)` goes straight to Bun and skips the pipeline. It returns how many packets went out. It only works on a bound socket.

Packets wait in the channel until they're sent. Once more than `maxPendingBytes` are waiting, new packets are dropped instead of closing the socket, and `channel.droppedPackets` counts them. Failed sends count there too.

Sending to a closed port can come back as connection refused. Netify ignores that on UDP and carries on with the batch. It never reaches `exceptionCaught`.

## Broadcast and multicast

Broadcast needs `setBroadcast(true)` before the first send.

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

For multicast, bind to the group's port and call `channel.joinGroup('239.1.2.3')`. The OS picks the interface unless you pass one as the second argument. `setTtl(1)` keeps your own sends on the local network.

## Before you ship

Bun can't pause reads on a UDP socket. Packets keep coming however far behind your pipeline gets, and your handlers have to shed load themselves. If a handler calls `pauseReads()` for [async work](/guide/handlers#async-work), packets that arrive meanwhile wait in the channel. Past `maxBacklogBytes` (1 MiB by default) the channel fails with `Read backlog is full` and closes the socket. Keep pauses short on UDP.

Large payloads aren't split for you. Keep packets under about 1200 bytes to fit the path MTU on nearly every network.

A server socket takes datagrams from every client into one kernel buffer. The system default is about 200 KB on Linux, which a few hundred busy clients can fill between two reads, and the kernel drops whatever doesn't fit. Ask for more when you bind:

```ts twoslash
import { DatagramBootstrap, type DatagramChannel } from '@netifyjs/netify'

declare const setup: (channel: DatagramChannel) => void
// ---cut---
await new DatagramBootstrap()
  .handler(setup)
  .bind({ port: 9000, receiveBufferSize: 4 * 1024 * 1024 })
```

Linux won't go past `net.core.rmem_max`, so raise that on the host too. If the system grants less, the channel's logger gets `Socket buffer is smaller than asked`. `grep Udp: /proc/net/snmp` shows the drops as `RcvbufErrors`.
