---
title: UDP server in Bun
description: 'Send and receive UDP datagrams on Bun or Node.js with DatagramBootstrap. Replies, connected sockets, sending to many players, broadcast and multicast.'
---

# UDP

UDP sends single packets with no connection. A packet can go missing or arrive out of order, and nothing tells you. If messages have to arrive, use [Reliable UDP](/transports/reliable).

`DatagramBootstrap` opens one socket with one channel. Every packet in or out goes through its pipeline as a `DatagramPacket`.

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

`reply` builds a packet addressed to the `sender`. To build one yourself, pass content and a recipient, like `new DatagramPacket('hi', { hostname, port })`. Content can be a string, a `Uint8Array` or a `ByteBuf`.

`channelReadComplete` runs once after each burst from Bun. Write replies in `channelRead` and flush in `channelReadComplete` to send the burst back in one `sendMany` call. A flush in `channelRead` sends that reply alone.

On a bound socket, each packet needs a recipient. Without one, `exceptionCaught` gets `Recipient is missing`.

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

The address fields are under [Datagrams](/reference/options#datagrams), and the methods under [`DatagramChannel`](/reference/api#datagramchannel).

## Sending to many players

Packets flushed in the same event loop turn go to Bun in one `sendMany` call, up to 1024 at a time. That holds whether you flush once per tick or after every packet.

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

For the same bytes to everyone, `channel.sendMany(content, recipients)` skips the pipeline and returns how many went out. It only works on a bound socket.

Past `maxPendingBytes` waiting, new packets are dropped and the socket stays open. `channel.droppedPackets` counts them, along with failed sends.

Connection refused from a closed port is ignored. The rest of the batch still goes, and nothing reaches `exceptionCaught`.

## Broadcast and multicast

A broadcast reaches every machine on the local network. Call `setBroadcast(true)` before the first send.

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

Multicast only reaches machines that joined the group. Bind to the group's port and call `channel.joinGroup('239.1.2.3')`. Pass an interface as the second argument, or the OS picks one. `setTtl(1)` keeps your sends on the local network.

## Before you ship

### Reads can't be paused

Bun can't pause reads on a UDP socket. Your handlers have to drop work when overloaded. During `pauseReads()` for [async work](/guide/handlers#async-work), packets wait in the channel. Past `maxBacklogBytes` (1 MiB) the channel fails with `Read backlog is full` and closes. Keep pauses short.

### Packet size

Netify doesn't split payloads. Keep each under about 1200 bytes to fit the path MTU on nearly every network.

### The receive buffer

On Linux the kernel receive buffer defaults to about 200 KB. A few hundred busy clients can fill it between reads, and the kernel drops the rest. Ask for a bigger one when you bind:

```ts twoslash
import { type DatagramChannel } from '@netifyjs/netify'

declare const setup: (channel: DatagramChannel) => void
// ---cut---
import { DatagramBootstrap } from '@netifyjs/netify'

await new DatagramBootstrap()
  .handler(setup)
  .bind({ port: 9000, receiveBufferSize: 4 * 1024 * 1024 })
```

Linux caps it at `net.core.rmem_max`, so raise that too. If you get less, the logger gets `Socket buffer is smaller than asked`. Kernel drops show as `RcvbufErrors` in `grep Udp: /proc/net/snmp`.

### More than one core

Pass `threads: 4` to `bind` to read and send on four other threads. Each player's packets stay in order. See [Connection threads](/scaling/workers#connection-threads).

## Next

- [Reliable UDP](/transports/reliable) when packets have to arrive
- [Game servers](/scaling/games) for a tick loop that sends to many players
