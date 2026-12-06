---
title: HTTP codecs
description: "Netify's HTTP/1.x codecs for Bun, modelled on Netty's, with keep-alive, pipelining, streamed bodies and size limits."
---

# HTTP

If you're building an ordinary web API, `Bun.serve` is the better fit, because these codecs don't come with a router or middleware. Pick them when HTTP is one protocol among several on a server, when you're running the [WebSocket codec](/transports/websocket#the-websocket-codec) (which starts every connection as HTTP), or when you want an HTTP client that runs through a pipeline.

A codec is a pair of handlers that turns bytes into messages and messages back into bytes. Here the messages are HTTP/1.x requests and responses, and the codecs work like Netty's.

## A server

```ts twoslash
import {
  ConsoleLogger,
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

const logger = new ConsoleLogger()

/**
 * Says hello with the path that was asked for
 * @class
 */
class HelloHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Answers with a plain text 200
   * @param context where the response goes
   * @param message the aggregated request
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof FullHttpRequest)) return

    const response = new FullHttpResponse(
      HttpResponseStatus.OK,
      `Hello from ${message.uri}\n`,
    )
    response.headers.set('Content-Type', 'text/plain; charset=utf-8')
    response.setContentLength(response.content.readableBytes)
    response.setKeepAlive(message.isKeepAlive())
    context.writeAndFlush(response)

    if (!message.isKeepAlive()) void context.close()
  }

  /**
   * Drops the connection on a bad request
   * @param context the connection
   * @param error what went wrong
   */
  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    logger.warn({ err: error }, 'Bad request')
    void context.close()
  }
}

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<HttpServerCodec>('codec', new HttpServerCodec())
      .addLast<HttpObjectAggregator>(
        'aggregator',
        new HttpObjectAggregator(64 * 1024),
      )
      .addLast<HelloHandler>('hello', new HelloHandler())
  })
  .bind({ port: 8080 })
```

Two handlers do the HTTP work here. `HttpServerCodec` decodes requests and encodes responses, and `HttpObjectAggregator` joins each request's head and body into a single `FullHttpRequest`. The number you pass the aggregator is the largest body it'll accept. Anything bigger gets a `413` and the connection closes, so keep that limit as small as your app allows.

The encoder only writes the headers you set. Every response needs `setContentLength` or a chunked body. The codec also never closes a healthy connection. When a request isn't keep-alive, close the channel once you've written the response, as the handler above does. `close()` sends whatever's queued before it ends the socket.

Bad input reaches `exceptionCaught` as a `DecoderError`, and the channel closes afterwards whatever your handler does.

## A client

```ts twoslash
import {
  Bootstrap,
  FullHttpRequest,
  FullHttpResponse,
  HttpClientCodec,
  HttpMethod,
  HttpObjectAggregator,
  InboundHandlerAdapter,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Prints each response
 * @class
 */
class PrintHandler extends InboundHandlerAdapter<unknown> {
  /**
   * Prints the status and body
   * @param context unused
   * @param message the aggregated response
   */
  public override channelRead(context: HandlerContext, message: unknown): void {
    if (!(message instanceof FullHttpResponse)) return

    console.log(message.status.toString())
    console.log(message.content.toString())
  }
}

const channel = await new Bootstrap()
  .handler((child: Channel): void => {
    child.pipeline
      .addLast<HttpClientCodec>('codec', new HttpClientCodec())
      .addLast<HttpObjectAggregator>(
        'aggregator',
        new HttpObjectAggregator(1024 * 1024),
      )
      .addLast<PrintHandler>('print', new PrintHandler())
  })
  .connect({ hostname: '127.0.0.1', port: 8080 })

const request = new FullHttpRequest(HttpMethod.GET, '/greeting')
request.headers.set('Host', '127.0.0.1:8080')
channel.writeAndFlush(request)
```

Set the `Host` header yourself, as the example does, because the encoder won't add it. The client codec remembers the method of each request it sends, which is how it knows that a `HEAD` response with a `Content-Length` has no body. You can also send several requests on one connection without waiting (pipelining), and the responses come back in the same order.

## Streaming a body

When a body is too big to hold in memory, leave out the aggregator and handle the pieces yourself. Each message then arrives in parts:

1. an `HttpRequest` or `HttpResponse` with the head
2. any number of `HttpContent` chunks
3. a `LastHttpContent`, which you always get, even when there's no body

Writing works the same way.

```ts twoslash
import {
  HttpContent,
  HttpResponse,
  HttpResponseStatus,
  LastHttpContent,
  type HandlerContext,
} from '@netifyjs/netify'

/**
 * Streams a body in three chunks
 * @param context where the response goes
 */
export const stream = (context: HandlerContext): void => {
  const head = new HttpResponse(HttpResponseStatus.OK)
  head.headers.set('Transfer-Encoding', 'chunked')

  context.write(head)
  context.write(new HttpContent('one '))
  context.write(new HttpContent('two '))
  context.writeAndFlush(new LastHttpContent('three'))
}
```

With `Transfer-Encoding: chunked` on the head, each `HttpContent` goes out as a chunk and `LastHttpContent` ends the body. Without it, the pieces go out back to back and the head needs a `Content-Length` instead.

If the body is too big to queue all at once, `writeAndFlush` one chunk and `await context.channel.writable()` before writing the next. A channel only holds up to `maxPendingBytes` and closes if you go past that (see [backpressure](/guide/how-it-works#backpressure)).

## Messages and headers

```ts twoslash
import {
  FullHttpRequest,
  FullHttpResponse,
  HttpMethod,
  HttpResponseStatus,
} from '@netifyjs/netify'

const request = new FullHttpRequest(HttpMethod.POST, '/scores', '{"score":10}')
request.headers.set('Content-Type', 'application/json')
request.setContentLength(request.content.readableBytes)

const created = new FullHttpResponse(HttpResponseStatus.valueOf(201))
console.log(created.status.reasonPhrase, request.isKeepAlive())
```

Constructors take the required parts first, and the version defaults to HTTP/1.1. A body can be a string, a `Uint8Array` or a `ByteBuf`. `HttpResponseStatus` has constants for the common codes, and `valueOf` covers the rest with the standard reason phrase.

`HttpHeaders` keeps headers in the order they arrived and matches names without caring about case. `set` and `add` throw a `TypeError` if a value contains a line break or a null byte. User input can't sneak extra headers into a message that way.

Every class is listed under [HTTP codecs](/reference/api#http-codecs).

## Limits

```ts twoslash
import { HttpServerCodec } from '@netifyjs/netify'

const codec = new HttpServerCodec({
  maxInitialLineLength: 2048,
  maxHeaderSize: 4096,
  maxChunkSize: 64 * 1024,
})
```

Both codecs take these limits, and their defaults are listed in [`HttpDecoderOptions`](/reference/options#httpdecoderoptions). `maxChunkSize` caps the size of each piece the decoder passes on, and a bigger chunk gets split into several pieces, as in Netty.

### Ambiguous requests

Request smuggling is an attack where a server and a proxy in front of it read the length of a request differently, and one request turns into two. To prevent it, the decoder rejects any request that could be read more than one way:

- a `Content-Length` that's empty, isn't a number, or shows up twice with different values
- a broken `Transfer-Encoding`, or on a request, any `Transfer-Encoding` other than chunked
- either header folded onto a second line
- control characters in the request target

A request with both `Transfer-Encoding: chunked` and `Content-Length` is read as chunked and gets `Connection: close`. And once the aggregator has sent a 413, nothing more from that connection reaches your handlers.

### Error responses

When `HttpServerCodec` can't parse a request, it answers with a status and closes the connection:

| Status | Sent for                                 |
| ------ | ---------------------------------------- |
| 400    | A malformed request                      |
| 414    | A first line over `maxInitialLineLength` |
| 431    | Headers over `maxHeaderSize`             |
| 501    | A `Transfer-Encoding` it doesn't support |
| 505    | Anything that isn't HTTP/1.x             |

The error still reaches `exceptionCaught`, where you can log it. If a response is already half written, the codec closes without sending the status.

To send these answers yourself, pass `answerBadRequests: false`. The `HttpDecoderError` you catch then carries the `status` to send. A standalone `HttpRequestDecoder` never answers at all.

## Next

- [Safety limits](/scaling/safety) for limits across the whole stack
- [WebSocket](/transports/websocket#the-websocket-codec) to upgrade a connection from HTTP
