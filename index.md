---
title: NetifyJS
titleTemplate: Real-time servers for Bun and Node.js
description: 'A TypeScript framework for game servers, chat and your own protocols on Bun and Node.js, over TCP, UDP, WebSocket and HTTP.'
layout: page
pageClass: landing
sidebar: false
aside: false
outline: false
---

<script setup>
import Landing from './.vitepress/theme/components/landing/index.vue'
</script>

<Landing>
<template #starter>

```ts twoslash
import {
  ChannelGroup,
  InboundHandlerAdapter,
  TextWebSocketFrame,
  WebSocketBootstrap,
  type HandlerContext,
  type WebSocketChannel,
} from '@netifyjs/netify'
// ---cut---
const room = new ChannelGroup()

class Chat extends InboundHandlerAdapter<TextWebSocketFrame> {
  public override channelActive(context: HandlerContext): void {
    room.add(context.channel)
  }

  public override channelRead(
    _context: HandlerContext,
    frame: TextWebSocketFrame,
  ): void {
    room.writeAndFlush(new TextWebSocketFrame(frame.text()))
  }
}

await new WebSocketBootstrap()
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<Chat>('chat', new Chat())
  })
  .bind({ port: 8080 })
```

</template>
<template #packets>

```ts twoslash
import { BinaryProtocol, Entity, Field, Packet } from '@netifyjs/protocol'
// ---cut---
export class Chat extends Packet.of({
  text: Field.string({ min: 1, max: 200 }),
}) {}

export class Walk extends Packet.of({
  x: Field.int8({ min: -1, max: 1 }),
  y: Field.int8({ min: -1, max: 1 }),
}) {}

export class Player extends Entity.of({
  name: Field.string({ max: 16 }),
  x: Field.float32(),
  y: Field.float32(),
}) {}

export const protocol = BinaryProtocol.of({ length: 2, opcode: 1 })
  .add<Chat>(1, Chat)
  .add<Walk>(2, Walk, 'client')
  .entity<Player>(1, Player)
```

</template>
<template #server>

```ts twoslash
import { Entity, Field, Packet, type Protocol } from '@netifyjs/protocol'
class Player extends Entity.of({
  name: Field.string({ max: 16 }),
  x: Field.float32(),
  y: Field.float32(),
}) {}
class Walk extends Packet.of({ x: Field.int8(), y: Field.int8() }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
declare const protocol: Protocol
import {
  Opened,
  PacketDispatcher,
  ProtocolServer,
  on,
  when,
  type Session,
} from '@netifyjs/protocol'
// ---cut---
const room = protocol.group()

class Lobby {
  @when<Opened>(Opened)
  public opened(session: Session): void {
    room.add(session)
  }

  @on<Chat>(Chat)
  public chat(session: Session, packet: Chat): void {
    room.send(packet)
  }
}

await ProtocolServer.listen({
  protocol,
  dispatcher: PacketDispatcher.of().add<Lobby>(new Lobby()),
  tcp: { port: 7000 },
  udp: { port: 7000 },
  websocket: { port: 7001 },
})
```

</template>
<template #world>

```ts twoslash
import { Entity, Field, Packet, type Protocol } from '@netifyjs/protocol'
class Player extends Entity.of({
  name: Field.string({ max: 16 }),
  x: Field.float32(),
  y: Field.float32(),
}) {}
class Walk extends Packet.of({ x: Field.int8(), y: Field.int8() }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
declare const protocol: Protocol
import {
  Opened,
  SyncWorld,
  on,
  when,
  type AnyEntity,
  type Session,
} from '@netifyjs/protocol'
// ---cut---
const place = (entity: AnyEntity): Player | null =>
  entity instanceof Player ? entity : null

const world = SyncWorld.of(protocol, { at: place })

class Game {
  @when<Opened>(Opened)
  public opened(session: Session<Player>): void {
    const player = world.add<Player>(new Player({ name: 'ada', x: 0, y: 0 }))
    session.user = player
    world.watch(session, { near: player, range: 200 })
  }

  @on<Walk>(Walk)
  public walk(session: Session<Player>, packet: Walk): void {
    if (session.user === null) return

    session.user.x += packet.x * 5
    session.user.y += packet.y * 5
  }
}

world.start(50)
```

</template>
<template #client>

```ts twoslash
import { Entity, Field, Packet, type Protocol } from '@netifyjs/protocol'
class Player extends Entity.of({
  name: Field.string({ max: 16 }),
  x: Field.float32(),
  y: Field.float32(),
}) {}
class Walk extends Packet.of({ x: Field.int8(), y: Field.int8() }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
declare const protocol: Protocol
import { ProtocolClient } from '@netifyjs/protocol'
declare const draw: (player: Player) => void
// ---cut---
const client = ProtocolClient.connect('wss://game.example.com', { protocol })

client.on<Chat>(Chat, (packet: Chat): void => {
  console.log(packet.text)
})

client.entities.onEnter<Player>(Player, (player: Player): void => {
  draw(player)
})

await client.ready
client.send(Chat.of({ text: 'hello everyone' }))
```

</template>
<template #resume>

```ts twoslash
import { Entity, Field, Packet, type Protocol } from '@netifyjs/protocol'
class Player extends Entity.of({
  name: Field.string({ max: 16 }),
  x: Field.float32(),
  y: Field.float32(),
}) {}
class Walk extends Packet.of({ x: Field.int8(), y: Field.int8() }) {}
class Chat extends Packet.of({ text: Field.string({ max: 200 }) }) {}
declare const protocol: Protocol
import {
  FileSessionStore,
  PacketDispatcher,
  ProtocolServer,
} from '@netifyjs/protocol'
declare const dispatcher: PacketDispatcher
// ---cut---
import { Cluster } from '@netifyjs/netify'

protocol.resumable({ timeout: 30_000 })

const server = await ProtocolServer.listen({
  protocol,
  dispatcher,
  sessions: FileSessionStore.of('./sessions'),
  websocket: { port: 7001 },
})

Cluster.onStop(async (): Promise<void> => {
  await server.suspend()
})
```

</template>
<template #tcp>

```ts twoslash
import {
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  ServerBootstrap,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'
// ---cut---
class Chat extends InboundHandlerAdapter<string> {
  public override channelRead(context: HandlerContext, line: string): void {
    context.writeAndFlush(`${line}\n`)
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineBasedFrameDecoder>(
        'lines',
        new LineBasedFrameDecoder({ maxLength: 512 }),
      )
      .addLast<StringDecoder>('text', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<Chat>('chat', new Chat())
  })
  .bind({ port: 7000 })
```

</template>
<template #udp>

```ts twoslash
import {
  DatagramBootstrap,
  DatagramPacket,
  InboundHandlerAdapter,
  type DatagramChannel,
  type HandlerContext,
} from '@netifyjs/netify'
// ---cut---
class Ping extends InboundHandlerAdapter<DatagramPacket> {
  public override channelRead(
    context: HandlerContext,
    packet: DatagramPacket,
  ): void {
    context.writeAndFlush(packet.reply('pong'))
  }
}

await new DatagramBootstrap()
  .handler((channel: DatagramChannel): void => {
    channel.pipeline.addLast<Ping>('ping', new Ping())
  })
  .bind({ port: 9000 })
```

</template>
<template #reliable>

```ts twoslash
import {
  InboundHandlerAdapter,
  ReliableBootstrap,
  ReliableMessage,
  type DatagramChannel,
  type HandlerContext,
} from '@netifyjs/netify'
// ---cut---
class Game extends InboundHandlerAdapter<ReliableMessage> {
  public override channelRead(
    context: HandlerContext,
    message: ReliableMessage,
  ): void {
    if (message.lane === 0) message.reply('got it')
  }
}

await new ReliableBootstrap()
  .options({
    lanes: [
      { delivery: 'reliable-ordered' },
      { delivery: 'unreliable-sequenced' },
    ],
  })
  .handler((channel: DatagramChannel): void => {
    channel.pipeline.addLast<Game>('game', new Game())
  })
  .bind({ port: 7777 })
```

</template>
<template #websocket>

```ts twoslash
import {
  InboundHandlerAdapter,
  TextWebSocketFrame,
  WebSocketBootstrap,
  type HandlerContext,
  type WebSocketChannel,
} from '@netifyjs/netify'
// ---cut---
class Lobby extends InboundHandlerAdapter<TextWebSocketFrame> {
  public override channelActive(context: HandlerContext): void {
    const channel = context.channel as WebSocketChannel
    channel.subscribe('lobby')
  }

  public override channelRead(
    context: HandlerContext,
    frame: TextWebSocketFrame,
  ): void {
    const channel = context.channel as WebSocketChannel
    channel.publish('lobby', frame.text())
  }
}

await new WebSocketBootstrap()
  .options({ path: '/play' })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<Lobby>('lobby', new Lobby())
  })
  .bind({ port: 8080 })
```

</template>
<template #http>

```ts twoslash
import {
  FullHttpRequest,
  FullHttpResponse,
  HttpObjectAggregator,
  HttpResponseStatus,
  HttpServerCodec,
  InboundHandlerAdapter,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'
// ---cut---
class Hello extends InboundHandlerAdapter<FullHttpRequest> {
  public override channelRead(
    context: HandlerContext,
    request: FullHttpRequest,
  ): void {
    const response = new FullHttpResponse(HttpResponseStatus.OK, 'hello')
    response.setContentLength(response.content.readableBytes)
    response.setKeepAlive(request.isKeepAlive())
    context.writeAndFlush(response)
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<HttpServerCodec>('http', new HttpServerCodec())
      .addLast<HttpObjectAggregator>(
        'body',
        new HttpObjectAggregator(65536),
      )
      .addLast<Hello>('hello', new Hello())
  })
  .bind({ port: 8000 })
```

</template>
<template #java>

```java
public class EchoHandler extends ChannelInboundHandlerAdapter {
  @Override
  public void channelRead(ChannelHandlerContext ctx, Object msg) {
    ctx.writeAndFlush(msg);
  }
}

new ServerBootstrap()
  .group(boss, workers)
  .channel(NioServerSocketChannel.class)
  .childHandler(new ChannelInitializer<SocketChannel>() {
    @Override
    public void initChannel(SocketChannel ch) {
      ch.pipeline().addLast("echo", new EchoHandler());
    }
  })
  .bind(9000).sync();
```

</template>
<template #netify>

```ts twoslash
import {
  InboundHandlerAdapter,
  ServerBootstrap,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'
// ---cut---
class EchoHandler extends InboundHandlerAdapter<unknown> {
  public override channelRead(
    context: HandlerContext,
    message: unknown,
  ): void {
    context.writeAndFlush(message)
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline.addLast<EchoHandler>('echo', new EchoHandler())
  })
  .bind({ port: 9000 })
```

</template>
</Landing>
