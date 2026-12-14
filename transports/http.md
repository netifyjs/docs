---
title: HTTP codecs
description: "Netify's HTTP/1.x codecs for Bun and Node.js, modelled on Netty's, with keep-alive, pipelining, streamed bodies and size limits."
---

# HTTP

HTTP/1.x codecs that work like Netty's. There's no router or middleware, so use `Bun.serve` for an ordinary web API. The [WebSocket codec](/transports/websocket#the-websocket-codec) starts every connection as HTTP.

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

`HttpServerCodec` decodes requests and encodes responses. `HttpObjectAggregator` joins head and body into one `FullHttpRequest`. Its argument is the largest body it accepts. A bigger one gets a `413` and the connection closes.

The encoder only writes the headers you set, so every response needs `setContentLength` or a chunked body. The codec never closes a healthy connection. Close it yourself when a request isn't keep-alive. `close()` sends what's queued first.

Bad input reaches `exceptionCaught` as a `DecoderError`, and the channel closes whatever your handler does.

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

The encoder won't add `Host`, so set it yourself. The client codec tracks each request's method, so a `HEAD` response with a `Content-Length` has no body. You can pipeline requests, and responses come back in the same order.

## Streaming a body

Leave out the aggregator and each message arrives in parts, the same way you write it:

1. an `HttpRequest` or `HttpResponse` with the head
2. any number of `HttpContent` chunks
3. a `LastHttpContent`, even with no body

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

Without `Transfer-Encoding: chunked`, the pieces go out back to back and the head needs a `Content-Length`.

For a big body, `writeAndFlush` one chunk and `await context.channel.writable()` before the next. A channel closes past `maxPendingBytes`. See [backpressure](/guide/how-it-works#backpressure).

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

The version defaults to HTTP/1.1. A body can be a string, a `Uint8Array` or a `ByteBuf`. `HttpResponseStatus.valueOf` covers codes without a constant, with the standard reason phrase.

`HttpHeaders` keeps arrival order and matches names case-insensitively. `set` and `add` throw a `TypeError` on a line break or null byte in a value.

Every class is under [HTTP codecs](/reference/api#http-codecs).

## Compression

Add `HttpCompressionHandler` between `HttpServerCodec` and `HttpObjectAggregator` to negotiate `Accept-Encoding` on inbound requests and compress outbound `FullHttpResponse` bodies.

```ts twoslash
import {
  HttpCompressionHandler,
  HttpObjectAggregator,
  HttpServerCodec,
  ServerBootstrap,
  type Channel,
} from '@netifyjs/netify'

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<HttpServerCodec>('codec', new HttpServerCodec())
      .addLast<HttpCompressionHandler>(
        'compress',
        new HttpCompressionHandler({
          algorithms: ['zstd', 'gzip'],
          minBytes: 512,
        }),
      )
      .addLast<HttpObjectAggregator>(
        'aggregator',
        new HttpObjectAggregator(64 * 1024),
      )
  })
  .bind({ port: 8080 })
```

It sets `Content-Encoding`, appends `Accept-Encoding` to `Vary` and updates `Content-Length`. Responses below `minBytes`, 204/304 responses, `HEAD` requests, responses with `Cache-Control: no-transform`, already-compressed media types and payloads that don't shrink stay untouched. See [`HttpCompressionOptions`](/reference/options#httpcompressionoptions).

## Limits

```ts twoslash
import { HttpServerCodec } from '@netifyjs/netify'

const codec = new HttpServerCodec({
  maxInitialLineLength: 2048,
  maxHeaderSize: 4096,
  maxHeaderCount: 64,
  maxTrailerCount: 16,
  maxChunkSize: 64 * 1024,
  keepAliveTimeout: 30_000,
  maxRequestsPerConnection: 1000,
})
```

Both codecs take the decoder limits. The defaults are in [`HttpDecoderOptions`](/reference/options#httpdecoderoptions) and [`HttpServerCodecOptions`](/reference/options#httpservercodecoptions). A chunk over `maxChunkSize` is split, as in Netty.

`maxHeaderCount` (100 by default) and `maxTrailerCount` (32 by default) cap header and chunked-trailer lines per message. On `HttpServerCodec`, `keepAliveTimeout` closes idle keep-alive connections between requests, and `maxRequestsPerConnection` adds `Connection: close` to the final allowed response and closes after flushing.

### Ambiguous requests

The decoder rejects requests a proxy could read differently:

- a `Content-Length` that's empty, isn't a number, or shows up twice with different values
- a broken `Transfer-Encoding`, or on a request, any `Transfer-Encoding` other than chunked
- either header folded onto a second line
- control characters in the request target

A request with both `Transfer-Encoding: chunked` and `Content-Length` is read as chunked and gets `Connection: close`. After a 413 from the aggregator, nothing more from that connection reaches your handlers.

### Error responses

When `HttpServerCodec` can't parse a request, it answers and closes:

| Status | Sent for                                 |
| ------ | ---------------------------------------- |
| 400    | A malformed request                      |
| 414    | A first line over `maxInitialLineLength` |
| 431    | Headers over `maxHeaderSize`             |
| 501    | A `Transfer-Encoding` it doesn't support |
| 505    | Anything that isn't HTTP/1.x             |

The error still reaches `exceptionCaught`. If a response is half written, it closes without the status.

To answer yourself, pass `answerBadRequests: false` and read `status` from the `HttpDecoderError`. A standalone `HttpRequestDecoder` never answers.

## Next

- [Safety limits](/scaling/safety) for limits across the whole stack
- [WebSocket](/transports/websocket#the-websocket-codec) to upgrade a connection from HTTP
