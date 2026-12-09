---
title: Send JSON messages
description: 'Frame JSON over TCP with a length prefix, decode it into typed messages, reply with JSON and deal with bad input.'
---

# Send JSON messages

This server reads typed JSON messages, answers with JSON and sends an error back for invalid input.

## The server

```ts twoslash
import {
  ConsoleLogger,
  DecoderError,
  InboundHandlerAdapter,
  LengthFieldBasedFrameDecoder,
  LengthFieldPrepender,
  MessageToMessageDecoder,
  MessageToMessageEncoder,
  ServerBootstrap,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const logger = new ConsoleLogger()

/**
 * What a client can send
 */
export type ClientMessage =
  | { readonly type: 'join'; readonly name: string }
  | { readonly type: 'chat'; readonly text: string }

/**
 * What the server sends back
 */
export type ServerMessage =
  | { readonly type: 'welcome'; readonly name: string }
  | { readonly type: 'chat'; readonly text: string }
  | { readonly type: 'error'; readonly reason: string }

/**
 * Turns JSON text into client messages
 * @class
 */
export class JsonDecoder extends MessageToMessageDecoder<
  string,
  ClientMessage
> {
  /**
   * Checks the shape of a parsed value
   * @param value whatever JSON.parse gave back
   */
  private static valid(value: unknown): value is ClientMessage {
    if (typeof value !== 'object' || value === null) return false
    if (!('type' in value)) return false

    if (value.type === 'join') {
      return 'name' in value && typeof value.name === 'string'
    }

    if (value.type === 'chat') {
      return 'text' in value && typeof value.text === 'string'
    }

    return false
  }

  /**
   * Takes strings
   * @param message what came in
   */
  protected accepts(message: unknown): message is string {
    return typeof message === 'string'
  }

  /**
   * Parses the text and checks it
   * @param context where this handler sits
   * @param text one whole message
   * @param out gets the message
   */
  protected decode(
    context: HandlerContext,
    text: string,
    out: ClientMessage[],
  ): void {
    const value: unknown = JSON.parse(text)
    if (!JsonDecoder.valid(value)) throw new DecoderError('Message is invalid')

    out.push(value)
  }
}

/**
 * Turns server messages into JSON text
 * @class
 */
export class JsonEncoder extends MessageToMessageEncoder<
  ServerMessage,
  string
> {
  /**
   * Takes server messages
   * @param message what's being written
   */
  protected accepts(message: unknown): message is ServerMessage {
    return typeof message === 'object' && message !== null && 'type' in message
  }

  /**
   * Writes the message as JSON
   * @param context where this handler sits
   * @param message what's being sent
   * @param out gets the text
   */
  protected encode(
    context: HandlerContext,
    message: ServerMessage,
    out: string[],
  ): void {
    out.push(JSON.stringify(message))
  }
}

/**
 * Greets players and echoes their chat
 * @class
 */
export class ChatHandler extends InboundHandlerAdapter<ClientMessage> {
  /**
   * Answers each message
   * @param context where this handler sits
   * @param message a checked client message
   */
  public override channelRead(
    context: HandlerContext,
    message: ClientMessage,
  ): void {
    switch (message.type) {
      case 'join':
        this.send(context, { type: 'welcome', name: message.name })
        break
      case 'chat':
        this.send(context, { type: 'chat', text: message.text })
        break
    }
  }

  /**
   * Tells the client about bad input, closes on anything else
   * @param context where this handler sits
   * @param error what went wrong
   */
  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    if (error instanceof DecoderError) {
      this.send(context, { type: 'error', reason: error.message })
      return
    }

    logger.warn({ err: error, channel: context.channel.id }, 'Channel failed')
    void context.close()
  }

  /**
   * Writes a typed reply
   * @param context where this handler sits
   * @param message the reply
   */
  private send(context: HandlerContext, message: ServerMessage): void {
    context.writeAndFlush(message)
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LengthFieldBasedFrameDecoder>(
        'framer',
        new LengthFieldBasedFrameDecoder({
          maxFrameLength: 16 * 1024,
          lengthFieldLength: 4,
          initialBytesToStrip: 4,
        }),
      )
      .addLast<LengthFieldPrepender>(
        'prepender',
        new LengthFieldPrepender({ lengthFieldLength: 4 }),
      )
      .addLast<StringDecoder>('text', new StringDecoder())
      .addLast<StringEncoder>('bytes', new StringEncoder())
      .addLast<JsonDecoder>('json', new JsonDecoder())
      .addLast<JsonEncoder>('encoder', new JsonEncoder())
      .addLast<ChatHandler>('chat', new ChatHandler())
  })
  .bind({ port: 7000 })
```

Each message is a four byte length followed by UTF-8 JSON. Coming in, the framer cuts out a message, `StringDecoder` makes it text and `JsonDecoder` parses and checks it. Replies go back through the same steps in reverse.

## Why a length prefix

TCP is a stream and [a framer](/guide/codecs) comes first. Newline separated JSON breaks on a pretty-printed message. A length prefix doesn't care what's inside, and the framer can refuse a message from its header. Over `maxFrameLength`, it raises `Frame is too large` and closes the connection without buffering the body.

Set `maxFrameLength` to the biggest message your clients really send. 16 KiB is plenty for chat and game input.

## Checking the shape

`JSON.parse` returns `any`, and a client can send `{"type":"chat","text":42}`. The decoder checks every field. Handlers after it only see a `ClientMessage`, narrowed by the `switch` on `type`.

With many message types, a schema library like Zod or Valibot keeps types and checks in one place. Call its parse inside `decode` and throw a `DecoderError` when it fails.

## Bad JSON

A parse failure and a failed check both reach `exceptionCaught` as a `DecoderError`. `MessageToMessageDecoder` doesn't close the connection. You can:

- Reply with an error and carry on, as the sample does.
- Close the connection. On a public server, bad input usually means someone poking at it.

To close, write the error and call `context.close()` straight after. The error reply still goes out first.

::: tip
Framer errors are `DecoderError`s too, and the framer closes the connection itself after `exceptionCaught`. The error reply still reaches the client first.
:::

## Trying it

This Bun client sends one message and prints the reply.

```ts twoslash
const body = new TextEncoder().encode(
  JSON.stringify({ type: 'join', name: 'alice' }),
)

const frame = new Uint8Array(4 + body.length)
new DataView(frame.buffer).setUint32(0, body.length)
frame.set(body, 4)

await Bun.connect({
  hostname: '127.0.0.1',
  port: 7000,
  socket: {
    open: (socket): void => {
      socket.write(frame)
    },
    data: (socket, data: Buffer): void => {
      console.log(data.subarray(4).toString())
      socket.end()
    },
  },
})
```

It prints `{"type":"welcome","name":"alice"}`. It assumes the reply arrives in one piece. A real client needs its own framer. A Netify [client](/guide/clients) can use the same pipeline as the server.

## Over WebSocket

A WebSocket message arrives whole, so there's no framer or length prefix. With `WebSocketBootstrap`, a text message reaches your pipeline as a `TextWebSocketFrame`, and a string you write goes back as text. Swap the framer and string codecs for one small decoder and keep the JSON classes.

```ts twoslash
import { InboundHandlerAdapter } from '@netifyjs/netify'

declare class JsonDecoder extends InboundHandlerAdapter<unknown> {}
declare class JsonEncoder extends InboundHandlerAdapter<unknown> {}
declare class ChatHandler extends InboundHandlerAdapter<unknown> {}
// ---cut---
import {
  MessageToMessageDecoder,
  TextWebSocketFrame,
  WebSocketBootstrap,
  type HandlerContext,
  type WebSocketChannel,
} from '@netifyjs/netify'

/**
 * Pulls the text out of text frames
 * @class
 */
export class FrameText extends MessageToMessageDecoder<
  TextWebSocketFrame,
  string
> {
  /**
   * Takes text frames
   * @param message what came in
   */
  protected accepts(message: unknown): message is TextWebSocketFrame {
    return message instanceof TextWebSocketFrame
  }

  /**
   * Passes the text on
   * @param context where this handler sits
   * @param frame one whole message
   * @param out gets the text
   */
  protected decode(
    context: HandlerContext,
    frame: TextWebSocketFrame,
    out: string[],
  ): void {
    out.push(frame.text())
  }
}

await new WebSocketBootstrap()
  .options({ path: '/play', maxPayloadLength: 16 * 1024 })
  .childHandler((channel: WebSocketChannel): void => {
    channel.pipeline
      .addLast<FrameText>('text', new FrameText())
      .addLast<JsonDecoder>('json', new JsonDecoder())
      .addLast<JsonEncoder>('encoder', new JsonEncoder())
      .addLast<ChatHandler>('chat', new ChatHandler())
  })
  .bind({ port: 8080 })
```

`maxPayloadLength` caps message size. A browser talks to this with `socket.send(JSON.stringify(message))` and `JSON.parse(event.data)`. Binary frames are ignored because nothing in the pipeline accepts them.

## Next

- More on framing, and on writing your own encoders and decoders, in [Codecs](/guide/codecs).
- [Log players in](/recipes/logins) builds a login step on top of messages like these.
- The native server's other options are on the [WebSocket](/transports/websocket) page.
