---
title: Migrating from ws to Bun
description: 'Port a ws WebSocket server to Netify on Bun or Node.js. Connections, messages, verifyClient and broadcasts mapped to handlers, the upgrade hook and native topics.'
---

# From ws

Netify's [`WebSocketBootstrap`](/transports/websocket) runs on Bun's native WebSocket server and gives each connection a pipeline. Your callbacks move into handler classes, and a broadcast loop becomes one publish to a topic.

## What maps to what

| ws                                    | Netify                                    |
| ------------------------------------- | ----------------------------------------- |
| `new WebSocketServer({ port })`       | `new WebSocketBootstrap().bind({ port })` |
| `wss.on('connection')`                | `childHandler`, then `channelActive`      |
| `ws.on('message')`                    | `channelRead`                             |
| `ws.send(data)`                       | `context.writeAndFlush(data)`             |
| `ws.on('close')`                      | `channelInactive`                         |
| `ws.on('error')`                      | `exceptionCaught`                         |
| `ws.close()`                          | `context.close()`                         |
| `verifyClient`                        | The `upgrade` hook                        |
| `maxPayload`                          | `maxPayloadLength`                        |
| `wss.clients.forEach(c => c.send(m))` | `server.publish(topic, m)`                |

## Echo with a broadcast

This `ws` server echoes each message back and tells everyone else about it:

```ts
const wss = new WebSocketServer({ port: 8080, maxPayload: 64 * 1024 })

wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    ws.send(`echo: ${data}`)

    for (const client of wss.clients) {
      if (client !== ws) client.send(`someone said ${data}`)
    }
  })
})
```

In Netify it becomes:

```ts twoslash
import {
  InboundHandlerAdapter,
  TextWebSocketFrame,
  WebSocketBootstrap,
  WebSocketChannel,
  WebSocketHandshakeComplete,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Echoes to the sender and tells everyone else
 * @class
 */
class EchoHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Joins the shared topic
   * @param context the new connection
   * @param event a user event
   */
  public override userEventTriggered(
    context: HandlerContext,
    event: unknown,
  ): void {
    if (!(event instanceof WebSocketHandshakeComplete)) return
    if (context.channel instanceof WebSocketChannel) {
      context.channel.subscribe('everyone')
    }
  }

  /**
   * Answers and passes the text on
   * @param context the sender
   * @param message a frame
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof TextWebSocketFrame)) return
    if (!(context.channel instanceof WebSocketChannel)) return

    const text = message.text()

    context.writeAndFlush(`echo: ${text}`)
    context.channel.publish('everyone', `someone said ${text}`)
  }
}

await new WebSocketBootstrap()
  .options({ maxPayloadLength: 64 * 1024 })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline.addLast<EchoHandler>('echo', new EchoHandler())
  })
  .bind({ port: 8080 })
```

Each connection subscribes to `everyone` once its handshake completes. One `publish` reaches every subscriber except the sender. Messages arrive as a `TextWebSocketFrame` or `BinaryWebSocketFrame`, where `ws` gives you a `Buffer`.

Your server can stay on Node.js 22.15 or newer, or move to Bun. The code is the same on both.

## Pings and slow clients

Pings are answered for you, and idle sockets get pinged. To send your own, write a `PingWebSocketFrame`. For clients that read too slowly, see [slow clients](/transports/websocket#slow-clients).

## Clients

`WebSocketBootstrap` only does servers. For a client, use the `WebSocket` that's built into Bun and Node.js.

## Next

- [WebSocket](/transports/websocket), for rooms, the upgrade hook and the codec
- [Handlers](/guide/handlers) has every handler callback
