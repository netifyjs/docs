---
title: Netify API reference
description: 'Every export of @netifyjs/netify grouped by area, with the main classes listed member by member.'
---

# API

Everything here imports from the package root, `@netifyjs/netify`. Exports come first, grouped by area with a line on each, and then the main classes member by member. Settings types have their own tables in [Options](/reference/options).

## Exports

### Bootstraps

For starting TCP servers and clients. [How it works](/guide/how-it-works) and [TCP](/transports/tcp) show them in use.

| Export               | Kind  | What it is                                          |
| -------------------- | ----- | --------------------------------------------------- |
| `ServerBootstrap`    | Class | Builds and binds a TCP or Unix socket server        |
| `ServerChannel`      | Class | A listening server and its child channels           |
| `Bootstrap`          | Class | Builds and connects a TCP or Unix client            |
| `ReconnectingClient` | Class | Client that reconnects with backoff                 |
| `Dispatcher`         | Class | Bun socket handler that gives each socket a channel |
| `ServerAddress`      | Type  | Host and port, or Unix path, of a server            |
| `BindOptions`        | Type  | `TcpBindOptions \| UnixBindOptions`                 |
| `TcpBindOptions`     | Type  | Host and port to listen on                          |
| `UnixBindOptions`    | Type  | Unix socket path to listen on                       |
| `ConnectOptions`     | Type  | `TcpConnectOptions \| UnixConnectOptions`           |
| `TcpConnectOptions`  | Type  | Host and port to connect to                         |
| `UnixConnectOptions` | Type  | Unix socket path to connect to                      |
| `ServerOptions`      | Type  | Settings for the listening socket                   |
| `ClientOptions`      | Type  | Socket settings for a client, with TLS              |
| `SocketOptions`      | Type  | Settings for each TCP connection                    |
| `ReconnectOptions`   | Type  | Backoff settings for `ReconnectingClient`           |
| `ReconnectEvents`    | Type  | Connect, disconnect and retry callbacks             |
| `DispatcherEvents`   | Type  | Callbacks a `Dispatcher` reports to                 |
| `SocketData`         | Type  | `Channel \| undefined`, the data on a Bun socket    |

### Buffers

For reading and writing bytes. [ByteBuf](/guide/bytebuf) explains buffers, and [Game servers](/scaling/games#packing-state) covers packing values into bits.

| Export             | Kind  | What it is                                     |
| ------------------ | ----- | ---------------------------------------------- |
| `ByteBuf`          | Class | Growable buffer with reader and writer indexes |
| `ByteBufPool`      | Class | Free list that pooled buffers go back to       |
| `BitReader`        | Class | Reads values a few bits at a time              |
| `BitWriter`        | Class | Writes values a few bits at a time             |
| `Quantizer`        | Class | Packs a number range into a fixed bit width    |
| `Endian`           | Type  | `'big' \| 'little'`                            |
| `QuantizerOptions` | Type  | Range and bit width for a `Quantizer`          |

### Channels

Connections, their pipelines, and the parts that carry bytes to and from the socket. [How it works](/guide/how-it-works) and [Pipeline](/guide/pipeline) explain how they fit together.

| Export            | Kind  | What it is                                               |
| ----------------- | ----- | -------------------------------------------------------- |
| `Channel`         | Class | One connection and its pipeline                          |
| `ShutdownEvent`   | Class | Fired on each channel by `shutdownGracefully`            |
| `Pipeline`        | Class | Ordered chain of handlers on a channel                   |
| `HandlerContext`  | Class | A handler's link in the pipeline                         |
| `ChannelGroup`    | Class | Set of channels for broadcasting                         |
| `AttributeKey`    | Class | Typed key for per channel state                          |
| `AttributeMap`    | Class | Per channel state store                                  |
| `QueueFullError`  | Class | Raised once a channel holds more than `maxPendingBytes`  |
| `SocketTransport` | Class | `Transport` over a Bun TCP or Unix socket                |
| `StreamOutbound`  | Class | Outbound side of a stream socket, the default            |
| `FlushScheduler`  | Class | Sends flushes at the end of a read or turn               |
| `ChannelOptions`  | Type  | Logger, write limits and outbound side for a channel     |
| `ChannelSetup`    | Type  | Function that builds a channel's pipeline                |
| `ChannelMatcher`  | Type  | Picks channels in a `ChannelGroup`                       |
| `Transport`       | Type  | The socket under a channel                               |
| `Outbound`        | Type  | Where a channel's outgoing bytes wait for the socket     |
| `OutboundFactory` | Type  | Builds an `Outbound` for a transport                     |
| `OutboundLimits`  | Type  | Water marks, pending cap and flush delay for an outbound |
| `OutboundEvents`  | Type  | Writability and failure callbacks an outbound reports to |
| `Flushable`       | Type  | Anything with a `send` that `FlushScheduler` can call    |

### Handlers

The handler types, and the base classes you extend to write your own. [Handlers](/guide/handlers) walks through them.

| Export                   | Kind  | What it is                                           |
| ------------------------ | ----- | ---------------------------------------------------- |
| `InboundHandlerAdapter`  | Class | Base for inbound handlers, forwards every event      |
| `OutboundHandlerAdapter` | Class | Base for outbound handlers, forwards every call      |
| `DuplexHandlerAdapter`   | Class | Base for handlers that do both                       |
| `SimpleInboundHandler`   | Class | Inbound base that only takes one message type        |
| `Outcome`                | Type  | `void \| Promise<void>`, what inbound methods return |
| `ChannelHandler`         | Type  | `InboundHandler \| OutboundHandler`                  |
| `InboundHandler`         | Type  | Callbacks for inbound events                         |
| `OutboundHandler`        | Type  | Callbacks for write, flush and close                 |
| `DuplexHandler`          | Type  | `InboundHandler & OutboundHandler`                   |
| `LifecycleCallbacks`     | Type  | `handlerAdded` and `handlerRemoved`                  |

### Built in handlers

Ready-made handlers you add to a pipeline. [Safety limits](/scaling/safety) covers the timeouts and rate limits, [Metrics](/scaling/metrics) the counters, and [Worker threads](/scaling/workers) offloading.

| Export                         | Kind  | What it is                                  |
| ------------------------------ | ----- | ------------------------------------------- |
| `IdleStateHandler`             | Class | Fires an `IdleStateEvent` after quiet time  |
| `IdleStateEvent`               | Class | Which side went idle                        |
| `ReadTimeoutHandler`           | Class | Closes a channel that stops reading         |
| `ReadTimeoutError`             | Class | Raised by `ReadTimeoutHandler`              |
| `WriteTimeoutHandler`          | Class | Closes a channel whose flush takes too long |
| `WriteTimeoutError`            | Class | Raised by `WriteTimeoutHandler`             |
| `LoggingHandler`               | Class | Logs every event that passes                |
| `MetricsHandler`               | Class | Counts connections, bytes and messages      |
| `ChannelTrafficShapingHandler` | Class | Limits one channel's bytes a second         |
| `GlobalTrafficShapingHandler`  | Class | Limits bytes a second across channels       |
| `TrafficShapingHandler`        | Class | Base of both traffic shaping handlers       |
| `OffloadHandler`               | Class | Sends messages to a `WorkerPool`            |
| `IdleState`                    | Type  | `'reader' \| 'writer' \| 'all'`             |
| `IdleOptions`                  | Type  | Timeouts for `IdleStateHandler`             |
| `OffloadOptions`               | Type  | Pool and limits for `OffloadHandler`        |
| `MetricsOptions`               | Type  | Settings for `MetricsHandler`               |
| `MetricsSnapshot`              | Type  | What `MetricsHandler.snapshot` returns      |
| `TrafficShapingOptions`        | Type  | Limits for the traffic shaping handlers     |

### Codecs

Decoders that split bytes into messages, and encoders that turn messages back into bytes. See [Codecs](/guide/codecs) for how to use them.

| Export                         | Kind  | What it is                                          |
| ------------------------------ | ----- | --------------------------------------------------- |
| `ByteToMessageDecoder`         | Class | Base for decoders that frame bytes                  |
| `MessageToByteEncoder`         | Class | Base for encoders that write bytes                  |
| `MessageToMessageDecoder`      | Class | Base for decoders that turn one message into others |
| `MessageToMessageEncoder`      | Class | Base for encoders that turn one message into others |
| `LengthFieldBasedFrameDecoder` | Class | Frames by a length field                            |
| `LengthFieldPrepender`         | Class | Writes a length field before each message           |
| `DelimiterBasedFrameDecoder`   | Class | Frames by delimiter bytes                           |
| `LineBasedFrameDecoder`        | Class | Frames by LF or CRLF                                |
| `FixedLengthFrameDecoder`      | Class | Frames by a fixed size                              |
| `StringDecoder`                | Class | Turns frames into strings                           |
| `StringEncoder`                | Class | Turns strings into UTF-8 bytes                      |
| `BinaryCodec`                  | Class | Encodes and decodes with your own functions         |
| `ProtobufCodec`                | Class | `BinaryCodec` for protobufjs types                  |
| `MessagePackCodec`             | Class | `BinaryCodec` for a MessagePack library             |
| `DecoderError`                 | Class | Raised when input can't be decoded                  |
| `EncoderError`                 | Class | Raised when a message can't be encoded              |
| `DecoderOptions`               | Type  | Cumulation limit for `ByteToMessageDecoder`         |
| `LengthFieldOptions`           | Type  | Layout of the length field                          |
| `LengthFieldLength`            | Type  | `1 \| 2 \| 3 \| 4 \| 8`                             |
| `PrependerOptions`             | Type  | Layout of the prepended length                      |
| `DelimiterOptions`             | Type  | Delimiters and frame limit                          |
| `LineOptions`                  | Type  | Line limit and stripping                            |
| `BinaryCodecOptions`           | Type  | Encode, decode and accepts functions                |
| `ProtobufType`                 | Type  | Shape of a protobufjs message type                  |
| `MessagePacker`                | Type  | Shape of a MessagePack library                      |

### HTTP codecs

HTTP/1.1 codecs and the message classes they produce, with examples on the [HTTP](/transports/http) page.

| Export                   | Kind  | What it is                                       |
| ------------------------ | ----- | ------------------------------------------------ |
| `HttpServerCodec`        | Class | Request decoder and response encoder together    |
| `HttpDecoderError`       | Class | A refused request, with the `status` to answer   |
| `HttpClientCodec`        | Class | Request encoder and response decoder together    |
| `HttpRequestDecoder`     | Class | Bytes to requests and content                    |
| `HttpResponseDecoder`    | Class | Bytes to responses and content                   |
| `HttpObjectDecoder`      | Class | Base for both decoders                           |
| `HttpRequestEncoder`     | Class | Requests and content to bytes                    |
| `HttpResponseEncoder`    | Class | Responses and content to bytes                   |
| `HttpObjectEncoder`      | Class | Base for both encoders                           |
| `HttpObjectAggregator`   | Class | Joins a message and its content into one         |
| `HttpMessage`            | Class | Base for requests and responses                  |
| `HttpRequest`            | Class | Request line and headers                         |
| `HttpResponse`           | Class | Status line and headers                          |
| `FullHttpRequest`        | Class | Request with its whole body                      |
| `FullHttpResponse`       | Class | Response with its whole body                     |
| `HttpContent`            | Class | A piece of a body                                |
| `LastHttpContent`        | Class | The last piece of a body, with trailers          |
| `HttpHeaders`            | Class | Header list with case-insensitive names          |
| `HttpMethod`             | Class | Request method, with constants like `GET`        |
| `HttpResponseStatus`     | Class | Status code and phrase, with constants like `OK` |
| `HttpVersion`            | Class | `HTTP_1_0` or `HTTP_1_1`                         |
| `HttpDecoderOptions`     | Type  | Line, header and chunk limits                    |
| `HttpServerCodecOptions` | Type  | Decoder limits plus `answerBadRequests`          |
| `HttpObject`             | Type  | `HttpMessage \| HttpContent`                     |
| `FullHttpMessage`        | Type  | `FullHttpRequest \| FullHttpResponse`            |
| `ContentSource`          | Type  | `ByteBuf \| Uint8Array \| string`                |
| `HeaderEntry`            | Type  | A name and value pair                            |
| `HeaderValue`            | Type  | `string \| number`                               |

### WebSocket codecs

WebSocket frames and protocol handlers for a TCP pipeline. [WebSocket](/transports/websocket#the-websocket-codec) has examples.

| Export                           | Kind     | What it is                                        |
| -------------------------------- | -------- | ------------------------------------------------- |
| `WebSocketServerProtocolHandler` | Class    | Server handshake and control frames               |
| `WebSocketClientProtocolHandler` | Class    | Client handshake and control frames               |
| `WebSocketProtocolHandler`       | Class    | Base for both protocol handlers                   |
| `WebSocketFrameDecoder`          | Class    | Bytes to frames                                   |
| `WebSocketFrameEncoder`          | Class    | Frames to bytes                                   |
| `WebSocketFrame`                 | Class    | Base for every frame                              |
| `TextWebSocketFrame`             | Class    | Text frame                                        |
| `BinaryWebSocketFrame`           | Class    | Binary frame                                      |
| `ContinuationWebSocketFrame`     | Class    | Next piece of a fragmented message                |
| `CloseWebSocketFrame`            | Class    | Close frame with status and reason                |
| `PingWebSocketFrame`             | Class    | Ping frame                                        |
| `PongWebSocketFrame`             | Class    | Pong frame                                        |
| `WebSocketHandshakeComplete`     | Class    | User event fired after the upgrade                |
| `WebSocketUpgrade`               | Class    | Swaps the HTTP codec for frame codecs             |
| `WebSocketKey`                   | Class    | `Sec-WebSocket-Key` and its accept value          |
| `WebSocketCloseStatus`           | Class    | Close codes, with constants like `NORMAL_CLOSURE` |
| `CorruptedFrameError`            | Class    | Raised on a bad frame, with a close code          |
| `HandshakeError`                 | Class    | Raised when the upgrade fails                     |
| `WebSocketOpcode`                | Constant | Frame opcodes by name                             |
| `WebSocketOpcodeValue`           | Type     | One of the `WebSocketOpcode` values               |
| `WebSocketServerOptions`         | Type     | Path, subprotocols and frame limit                |
| `WebSocketClientOptions`         | Type     | URL, subprotocols, headers and frame limit        |
| `WebSocketDecoderOptions`        | Type     | Masking rule and frame limit                      |
| `WebSocketEncoderOptions`        | Type     | Masking rule                                      |
| `FrameSource`                    | Type     | `ByteBuf \| Uint8Array \| string`                 |

### Datagrams

UDP sockets and packets. [UDP](/transports/udp) has examples.

| Export                   | Kind  | What it is                            |
| ------------------------ | ----- | ------------------------------------- |
| `DatagramBootstrap`      | Class | Builds and binds a UDP channel        |
| `DatagramChannel`        | Class | Channel over a UDP socket             |
| `DatagramPacket`         | Class | Payload with sender and recipient     |
| `DatagramBindOptions`    | Type  | Local host and port                   |
| `DatagramConnectOptions` | Type  | Remote host and port, plus local ones |
| `PacketAddress`          | Type  | Host and port of a packet             |

### Reliable UDP

UDP with delivery guarantees per lane and optional encryption. [Reliable UDP](/transports/reliable) explains it.

| Export              | Kind  | What it is                                                                             |
| ------------------- | ----- | -------------------------------------------------------------------------------------- |
| `ReliableBootstrap` | Class | Binds a reliable server or connects a client                                           |
| `ReliableHandler`   | Class | Pipeline handler that runs the protocol                                                |
| `ReliablePeer`      | Class | One connected peer                                                                     |
| `ReliableMessage`   | Class | A message from a peer on a lane                                                        |
| `PeerConnected`     | Class | User event when a peer connects                                                        |
| `PeerDisconnected`  | Class | User event when a peer leaves                                                          |
| `ReliableOptions`   | Type  | Every setting for `ReliableHandler`                                                    |
| `ReliableSettings`  | Type  | `ReliableOptions` without `role` and `server`                                          |
| `ReliableRole`      | Type  | `'server' \| 'client'`                                                                 |
| `ReliableServer`    | Type  | Channel and handler from `bind`                                                        |
| `ReliableClient`    | Type  | Channel, handler and peer from `connect`                                               |
| `LaneOptions`       | Type  | Delivery mode for a lane                                                               |
| `Delivery`          | Type  | `'reliable-ordered' \| 'reliable-unordered' \| 'unreliable-sequenced' \| 'unreliable'` |
| `EncryptionOptions` | Type  | Key pair and expected server key                                                       |
| `KeyPair`           | Type  | X25519 public and private key                                                          |
| `SimulateOptions`   | Type  | Fake loss, latency, jitter and duplicates                                              |
| `DisconnectReason`  | Type  | `'closed' \| 'timeout' \| 'resends' \| 'local'`                                        |
| `PeerState`         | Type  | `'connecting' \| 'connected' \| 'closed'`                                              |
| `PeerStats`         | Type  | Packet and resend counters                                                             |
| `PeerSnapshot`      | Type  | Counts from `peer.snapshot()`                                                          |
| `HandlerSnapshot`   | Type  | Totals from `handler.snapshot()`                                                       |

### WebSocket server

The native WebSocket server, built on `Bun.serve` and covered in [WebSocket](/transports/websocket).

| Export                      | Kind  | What it is                                |
| --------------------------- | ----- | ----------------------------------------- |
| `WebSocketBootstrap`        | Class | Builds and binds a WebSocket server       |
| `WebSocketServer`           | Class | A running server and its channels         |
| `WebSocketChannel`          | Class | Channel over a Bun `ServerWebSocket`      |
| `WebSocketBootstrapOptions` | Type  | Path, TLS, limits and upgrade hook        |
| `WebSocketBindOptions`      | Type  | Host and port to listen on                |
| `UpgradeHandler`            | Type  | Decides whether to accept an upgrade      |
| `UpgradeVerdict`            | Type  | Accept with data, or refuse with a status |

### Workers

Thread pools and servers on several threads. [Worker threads](/scaling/workers) explains when to use each.

| Export               | Kind  | What it is                                |
| -------------------- | ----- | ----------------------------------------- |
| `WorkerPool`         | Class | Runs jobs on a pool of threads            |
| `WorkerService`      | Class | Answers pool jobs inside a thread         |
| `WorkerGroup`        | Class | Starts the same script on several threads |
| `WorkerPoolOptions`  | Type  | Script, thread count and queue limit      |
| `WorkerPoolStats`    | Type  | Counts from `pool.stats`                  |
| `WorkerGroupOptions` | Type  | Script, thread count and shared memory    |
| `WorkerGroupStats`   | Type  | Counts from `group.stats`                 |
| `WorkerTask`         | Type  | Function a `WorkerService` runs           |
| `WorkerRequest`      | Type  | Job sent to a thread                      |
| `WorkerReply`        | Type  | Answer from a thread                      |

### Cluster

Several processes sharing one port. See [Clustering](/scaling/clustering) for running them.

| Export           | Kind  | What it is                                  |
| ---------------- | ----- | ------------------------------------------- |
| `Cluster`        | Class | Starts, stops and reloads worker processes  |
| `RestartPolicy`  | Class | Backoff for bringing crashed workers back   |
| `ClusterOptions` | Type  | Script, worker count, restarts and timeouts |
| `ClusterStats`   | Type  | Counts from `cluster.stats`                 |
| `ReloadOrder`    | Type  | `'start-first' \| 'stop-first'`             |

### Sharding

A game world split over processes, explained in [Sharding](/scaling/sharding).

| Export               | Kind  | What it is                                |
| -------------------- | ----- | ----------------------------------------- |
| `ShardMap`           | Class | Maps zones to shards and ports            |
| `ShardMapOptions`    | Type  | Shard count and first port                |
| `ShardLink`          | Class | Messages, requests, handoffs and recalls  |
| `ShardLinkOptions`   | Type  | Id, peers, timeouts and message size      |
| `ShardLinkStats`     | Type  | Counts from `link.stats`                  |
| `ShardPeer`          | Type  | Where a shard listens, TCP or Unix socket |
| `ShardListener`      | Type  | Gets a message from another shard         |
| `ShardBytesListener` | Type  | Gets raw bytes from another shard         |
| `ShardResponder`     | Type  | Answers a request from another shard      |
| `Gateway`            | Class | Topics with subscribers on any shard      |
| `GatewayStats`       | Type  | Counts from `gateway.stats`               |

### Logging

Where channels send their warnings and debug lines.

| Export                 | Kind  | What it is                                                |
| ---------------------- | ----- | --------------------------------------------------------- |
| `ConsoleLogger`        | Class | Default logger, writes to the console                     |
| `Logger`               | Type  | Anything with `debug` and `warn` methods that take fields |
| `LogFields`            | Type  | `Record<string, unknown>`                                 |
| `LogLevel`             | Type  | `'debug' \| 'info' \| 'warn' \| 'silent'`                 |
| `ConsoleLoggerOptions` | Type  | `level`, the least important line that still gets printed |

Any logger with these two methods works, pino included. Pass it as `logger` in `ChannelOptions`. The default level is `'info'`, which hides debug lines, and `new ConsoleLogger({ level: 'debug' })` prints them too.

## Classes

The signatures below leave out `public`. `get` marks a getter and `static` a static member.

### Channel

`new Channel(transport: Transport, options?: ChannelOptions)`. You won't usually call this yourself, since the bootstraps build channels. Every write method returns `void`, and flushed bytes go out at the end of the current read or event loop turn. [Writing](/guide/how-it-works#writing) and [Closing](/guide/how-it-works#closing) explain the details.

| Member                           | Signature                                | What it does                                       |
| -------------------------------- | ---------------------------------------- | -------------------------------------------------- |
| `id`                             | `readonly number`                        | Unique id in this process                          |
| `pipeline`                       | `readonly Pipeline`                      | The handler chain                                  |
| `attributes`                     | `readonly AttributeMap`                  | Per channel state                                  |
| `closed`                         | `readonly Promise<void>`                 | Settles once it's closed and `channelInactive` ran |
| `isActive`                       | `get boolean`                            | Connected and set up                               |
| `isWritable`                     | `get boolean`                            | False above the high water mark                    |
| `isReadPaused`                   | `get boolean`                            | Reads are on hold                                  |
| `bytesRead`                      | `get number`                             | Bytes read so far                                  |
| `bytesWritten`                   | `get number`                             | Bytes the socket has taken so far                  |
| `pendingBytes`                   | `get number`                             | Bytes waiting for the socket                       |
| `remoteAddress`                  | `get string`                             | IP address of the other end                        |
| `remotePort`                     | `get number`                             | Port of the other end                              |
| `write`                          | `(message: unknown): void`               | Writes through the pipeline from the tail          |
| `flush`                          | `(): void`                               | Asks for what's been written to go out             |
| `writeAndFlush`                  | `(message: unknown): void`               | Writes and flushes                                 |
| `send`                           | `(bytes: Uint8Array \| ByteBuf): void`   | Sends encoded bytes past every handler and flushes |
| `flushed`                        | `(): Promise<void>`                      | Settles once everything written so far is sent     |
| `writable`                       | `(): Promise<void>`                      | Settles once it's below the high water mark        |
| `close`                          | `(): Promise<void>`                      | Sends what's queued, then closes                   |
| `abort`                          | `(): Promise<void>`                      | Drops anything queued and closes now               |
| `pauseReads`                     | `(): void`                               | Holds reads back until a matching `resumeReads`    |
| `resumeReads`                    | `(): void`                               | Undoes one `pauseReads`                            |
| `reserve`                        | `(size: number): number`                 | Offset of free room in `stagingBuffer`, or -1      |
| `stagingBuffer`                  | `get Uint8Array`                         | Where `reserve` hands out room                     |
| `commit`                         | `(unused?: number): void`                | Queues what was written into reserved room         |
| `activate`                       | `(setup?: ChannelSetup \| null): void`   | Runs setup and fires `channelActive`               |
| `receiveBytes`                   | `(bytes: Uint8Array): void`              | Transport hook for stream bytes                    |
| `receive`                        | `(message: unknown, size: number): void` | Transport hook for one message                     |
| `drained`                        | `(): void`                               | Transport hook for socket drain                    |
| `failed`                         | `(error: unknown): void`                 | Transport hook for socket errors                   |
| `ended`                          | `(): void`                               | Transport hook for socket close                    |
| `deferRead`                      | `(resume: () => void): void`             | Finishes a paused read before any held after it    |
| `Channel.defaultHighWaterMark`   | `static number`                          | `65536`                                            |
| `Channel.defaultLowWaterMark`    | `static number`                          | `32768`                                            |
| `Channel.defaultMaxPendingBytes` | `static number`                          | `4194304`                                          |
| `Channel.defaultMaxBacklogBytes` | `static number`                          | `1048576`                                          |
| `Channel.defaultCloseTimeout`    | `static number`                          | `5000`                                             |

`reserve`, `stagingBuffer` and `commit` are only safe from a handler whose `context.writesToSocket` is true. The transport hooks are there for bootstraps and custom transports, and bytes handed to `receive` or `receiveBytes` belong to the channel from then on. Once more than `maxPendingBytes` is waiting, the channel fails with a `QueueFullError` and closes.

### Pipeline

| Member                          | Signature                                                               | What it does                                       |
| ------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------- |
| `channel`                       | `readonly Channel`                                                      | Channel it belongs to                              |
| `logger`                        | `readonly Logger`                                                       | Logger for unhandled events                        |
| `version`                       | `number`                                                                | Counter that goes up whenever the pipeline changes |
| `addFirst`                      | `<T>(name: string, handler: T): this`                                   | Adds next to the head                              |
| `addLast`                       | `<T>(name: string, handler: T): this`                                   | Adds next to the tail                              |
| `addBefore`                     | `<T>(base: string, name: string, handler: T): this`                     | Adds on the head side of `base`                    |
| `addAfter`                      | `<T>(base: string, name: string, handler: T): this`                     | Adds on the tail side of `base`                    |
| `remove`                        | `(name: string): ChannelHandler`                                        | Removes and returns a handler                      |
| `replace`                       | `(base: string, name: string, handler: ChannelHandler): ChannelHandler` | Swaps a handler and returns the old one            |
| `get`                           | `(name: string): ChannelHandler \| null`                                | Handler by name                                    |
| `find`                          | `<T>(type: abstract new (...parameters: never[]) => T): T \| null`      | Handler by class                                   |
| `context`                       | `(name: string): HandlerContext \| null`                                | Context by name                                    |
| `names`                         | `(): string[]`                                                          | Handler names in order                             |
| `fireChannelActive`             | `(): void`                                                              | Starts `channelActive` at the head                 |
| `fireChannelInactive`           | `(): void`                                                              | Starts `channelInactive` at the head               |
| `fireChannelRead`               | `(message: unknown): void`                                              | Starts a read at the head                          |
| `fireChannelReadComplete`       | `(): void`                                                              | Starts `channelReadComplete`                       |
| `fireChannelWritabilityChanged` | `(): void`                                                              | Starts `channelWritabilityChanged`                 |
| `fireUserEventTriggered`        | `(event: unknown): void`                                                | Sends a user event through                         |
| `fireExceptionCaught`           | `(error: unknown): void`                                                | Sends an error through                             |
| `write`                         | `(message: unknown): void`                                              | Writes from the tail                               |
| `flush`                         | `(): void`                                                              | Flushes from the tail                              |
| `writeAndFlush`                 | `(message: unknown): void`                                              | Writes and flushes                                 |
| `close`                         | `(): Promise<void>`                                                     | Closes from the tail                               |

`T` extends `ChannelHandler` throughout. `get` hands back a plain `ChannelHandler`. Use `find` or `instanceof` when you need the real type.

### HandlerContext

| Member                          | Signature                  | What it does                                     |
| ------------------------------- | -------------------------- | ------------------------------------------------ |
| `name`                          | `readonly string`          | Name in the pipeline                             |
| `pipeline`                      | `readonly Pipeline`        | Pipeline it belongs to                           |
| `previous`                      | `HandlerContext \| null`   | Neighbour towards the head                       |
| `next`                          | `HandlerContext \| null`   | Neighbour towards the tail                       |
| `handler`                       | `get ChannelHandler`       | The handler it wraps                             |
| `channel`                       | `get Channel`              | The channel                                      |
| `writesToSocket`                | `get boolean`              | No outbound handler sits between it and the head |
| `fireChannelActive`             | `(): void`                 | Passes `channelActive` on                        |
| `fireChannelInactive`           | `(): void`                 | Passes `channelInactive` on                      |
| `fireChannelRead`               | `(message: unknown): void` | Passes a message on                              |
| `fireChannelReadComplete`       | `(): void`                 | Passes `channelReadComplete` on                  |
| `fireChannelWritabilityChanged` | `(): void`                 | Passes a writability change on                   |
| `fireUserEventTriggered`        | `(event: unknown): void`   | Passes a user event on                           |
| `fireExceptionCaught`           | `(error: unknown): void`   | Passes an error on                               |
| `write`                         | `(message: unknown): void` | Writes from this point                           |
| `flush`                         | `(): void`                 | Flushes from this point                          |
| `writeAndFlush`                 | `(message: unknown): void` | Writes and flushes from this point               |
| `close`                         | `(): Promise<void>`        | Closes from this point, settles once closed      |

### Handler methods

Inbound methods return `Outcome`, which is `void | Promise<void>`. Netify doesn't wait on a returned promise, but if it rejects, the error goes to `exceptionCaught`. Outbound `write`, `flush` and `close` return `void`, and anything they throw goes to `exceptionCaught` too. `handlerAdded` and `handlerRemoved` return `void`. For a message that has to wait on something, see [Async work](/guide/handlers#async-work).

### Codec bases

These members are `protected`, for your own subclasses to use or override.

| Class                  | Member         | Signature                                                   | What it does                                                     |
| ---------------------- | -------------- | ----------------------------------------------------------- | ---------------------------------------------------------------- |
| `ByteToMessageDecoder` | `decode`       | `(context: HandlerContext, input: ByteBuf, out: O[]): void` | Reads every whole message the input holds                        |
| `ByteToMessageDecoder` | `decodeLast`   | `(context: HandlerContext, input: ByteBuf, out: O[]): void` | Reads what's left once the peer is gone                          |
| `ByteToMessageDecoder` | `rewind`       | `(input: ByteBuf, message: O): boolean`                     | Moves the reader back to a decoded message that wasn't handed on |
| `ByteToMessageDecoder` | `takeFrame`    | `(input: ByteBuf, size: number): ByteBuf`                   | Takes the next `size` bytes as a frame                           |
| `ByteToMessageDecoder` | `frameOf`      | `(input: ByteBuf, index: number, size: number): ByteBuf`    | A frame from any position in the input                           |
| `ByteToMessageDecoder` | `pendingBytes` | `get number`                                                | Bytes held until a message is complete                           |
| `MessageToByteEncoder` | `accepts`      | `(message: unknown): message is T`                          | Picks the messages it encodes                                    |
| `MessageToByteEncoder` | `encode`       | `(context: HandlerContext, message: T): ByteBuf`            | Turns a message into bytes                                       |
| `MessageToByteEncoder` | `measure`      | `(message: T): number`                                      | Most bytes a message can take, or -1 to skip writing in place    |
| `MessageToByteEncoder` | `encodeInto`   | `(message: T, target: Uint8Array, offset: number): number`  | Writes a measured message in place, returns bytes used           |
| `MessageToByteEncoder` | `encodeTo`     | `(context: HandlerContext, message: T): void`               | Encodes and writes on, override it to write several buffers      |

Pooled frames from a `ByteToMessageDecoder` go back to the pool once `fireChannelRead` returns, so call `retain()` on any you keep. `measure` and `encodeInto` are optional. When you've written both and `context.writesToSocket` is true, the encoder writes straight into the channel's staging bytes.

### Outbound

An `Outbound` holds a channel's outgoing bytes until the socket takes them. You only need this for a custom transport. `ChannelOptions.outbound` takes an `OutboundFactory`, `(transport, limits, events) => Outbound`, and `StreamOutbound.of` is the default for TCP.

| Member          | Signature                  | What it does                                           |
| --------------- | -------------------------- | ------------------------------------------------------ |
| `isWritable`    | `readonly boolean`         | Below the high water mark                              |
| `pendingBytes`  | `readonly number`          | Bytes waiting to go out                                |
| `writtenBytes`  | `readonly number`          | Bytes the socket has taken                             |
| `stagingBuffer` | `readonly Uint8Array`      | Where reserved room points                             |
| `write`         | `(message: unknown): void` | Queues a message, throws a `TypeError` for other kinds |
| `reserve`       | `(size: number): number`   | Makes room to write into, or -1                        |
| `commit`        | `(unused?: number): void`  | Queues what was written into reserved room             |
| `flush`         | `(): void`                 | Asks for everything queued to go out                   |
| `send`          | `(): void`                 | Sends what was flushed straight away                   |
| `drain`         | `(): void`                 | Picks up again once the socket drains                  |
| `flushed`       | `(): Promise<void>`        | Settles once everything queued so far is out           |
| `reading`       | `(reading: boolean): void` | Tells it a read started or ended                       |
| `fail`          | `(error: Error): void`     | Drops what's waiting and refuses later writes          |

`StreamOutbound.stagingSize` is `65536`, the size of each shared staging block. `StreamOutbound.stagingLimit` is `4096`, the largest write that gets copied into staging, and bigger ones are queued by reference. `FlushScheduler.shared` is the scheduler every channel in a thread uses.

### ByteBuf

#### Creating

| Member                       | Signature                                                                                       | What it does                      |
| ---------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------- |
| `ByteBuf.allocate`           | `static (capacity?: number, maxCapacity?: number): ByteBuf`                                     | Empty buffer                      |
| `ByteBuf.wrap`               | `static (bytes: Uint8Array): ByteBuf`                                                           | Buffer over existing bytes        |
| `ByteBuf.wrapInto`           | `static (bytes: Uint8Array, target: ByteBuf): ByteBuf`                                          | Points `target` at existing bytes |
| `ByteBuf.fromString`         | `static (value: string): ByteBuf`                                                               | Buffer holding UTF-8 text         |
| `ByteBuf.copyBytes`          | `static (source: Uint8Array, from: number, target: Uint8Array, to: number, size: number): void` | Copies between arrays             |
| `ByteBuf.defaultCapacity`    | `static number`                                                                                 | `256`                             |
| `ByteBuf.defaultMaxCapacity` | `static number`                                                                                 | `67108864`                        |

#### Indexes and capacity

| Member             | Signature                  | What it does                      |
| ------------------ | -------------------------- | --------------------------------- |
| `readerIndex`      | `get set number`           | Next byte to read                 |
| `writerIndex`      | `get set number`           | Next byte to write                |
| `readableBytes`    | `get number`               | Bytes between the indexes         |
| `writableBytes`    | `get number`               | Room before capacity              |
| `capacity`         | `get number`               | Current size                      |
| `maxCapacity`      | `get number`               | Size it can grow to               |
| `array`            | `get Uint8Array`           | Backing array                     |
| `arrayOffset`      | `get number`               | Start of this buffer in `array`   |
| `isReadable`       | `(size?: number): boolean` | Has at least `size` bytes to read |
| `ensureWritable`   | `(size: number): this`     | Grows to fit `size` more bytes    |
| `clear`            | `(): this`                 | Resets both indexes               |
| `markReaderIndex`  | `(): this`                 | Saves the reader index            |
| `resetReaderIndex` | `(): this`                 | Goes back to the mark             |
| `skipBytes`        | `(size: number): this`     | Moves the reader index on         |
| `discardReadBytes` | `(): this`                 | Drops bytes already read          |

#### Reading and writing

Each number type comes in four forms. `getX(index)` and `setX(index, value)` work at a fixed position and leave the reader and writer indexes alone, while `readX()` and `writeX(value)` move them on. Forms that take more than one byte accept an optional `endian`, which is `'big'` by default.

| Type               | Value    | Bytes |
| ------------------ | -------- | ----- |
| `Int8` / `Uint8`   | `number` | 1     |
| `Int16` / `Uint16` | `number` | 2     |
| `Uint24`           | `number` | 3     |
| `Int32` / `Uint32` | `number` | 4     |
| `Int64` / `Uint64` | `bigint` | 8     |
| `Float32`          | `number` | 4     |
| `Float64`          | `number` | 8     |

| Member         | Signature                                                           | What it does                        |
| -------------- | ------------------------------------------------------------------- | ----------------------------------- |
| `readBytes`    | `(size: number): Uint8Array`                                        | Reads bytes into a copy             |
| `readSlice`    | `(size: number): ByteBuf`                                           | Reads bytes as a shared view        |
| `slice`        | `(index: number, size: number): ByteBuf`                            | Shared view, reader stays put       |
| `sliceInto`    | `(index: number, size: number, target: ByteBuf): ByteBuf`           | Points `target` at a shared view    |
| `writeBytes`   | `(source: Uint8Array \| ByteBuf): this`                             | Writes bytes                        |
| `writeBytes`   | `(source: ByteBuf, index: number, length: number): this`            | Writes part of another buffer       |
| `readString`   | `(size: number): string`                                            | Reads `size` bytes of UTF-8         |
| `writeString`  | `(value: string): number`                                           | Writes UTF-8, returns bytes written |
| `readVarUint`  | `(): number`                                                        | Reads an unsigned varint            |
| `writeVarUint` | `(value: number): this`                                             | Writes an unsigned varint           |
| `readVarInt`   | `(): number`                                                        | Reads a zigzag varint               |
| `writeVarInt`  | `(value: number): this`                                             | Writes a zigzag varint              |
| `indexOf`      | `(value: number \| Uint8Array, from?: number, to?: number): number` | Finds a byte or sequence            |
| `toUint8Array` | `(): Uint8Array`                                                    | Readable bytes as a view            |
| `copy`         | `(): ByteBuf`                                                       | Independent copy                    |
| `duplicate`    | `(): ByteBuf`                                                       | Shared bytes, own indexes           |
| `toString`     | `(): string`                                                        | Readable bytes as UTF-8             |

#### Reference counts

See [Pooled frames](/guide/bytebuf#pooled-frames).

| Member                | Signature                             | What it does                                                 |
| --------------------- | ------------------------------------- | ------------------------------------------------------------ |
| `retain`              | `(): this`                            | Adds an owner                                                |
| `release`             | `(): boolean`                         | Drops an owner, true if it was the last                      |
| `refCnt`              | `get number`                          | Owners it has                                                |
| `pooled`              | `get boolean`                         | Whether `release` hands it back to a pool                    |
| `detach`              | `(): this`                            | Leaves its pool for good                                     |
| `ByteBuf.forPool`     | `static (pool: ByteBufPool): ByteBuf` | Empty buffer that belongs to a pool                          |
| `ByteBuf.debugFrames` | `static boolean`                      | Released frames throw on use, set by `NETIFY_DEBUG_FRAMES=1` |

### ByteBufPool

| Member                     | Signature                 | What it does                       |
| -------------------------- | ------------------------- | ---------------------------------- |
| `constructor`              | `(limit?: number)`        | Keeps at most `limit` free buffers |
| `take`                     | `(): ByteBuf \| null`     | A free buffer, or null             |
| `give`                     | `(buffer: ByteBuf): void` | Keeps a released buffer            |
| `ByteBufPool.defaultLimit` | `static number`           | `1024`                             |

### ChannelGroup

See [Broadcasting](/guide/how-it-works#broadcasting).

| Member                | Signature                                                                  | What it does                                               |
| --------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `size`                | `get number`                                                               | Member count                                               |
| `[Symbol.iterator]`   | `(): Iterator<Channel>`                                                    | Iterates the members                                       |
| `add`                 | `(channel: Channel): this`                                                 | Adds a channel until it closes                             |
| `remove`              | `(channel: Channel): boolean`                                              | Removes without closing                                    |
| `has`                 | `(channel: Channel): boolean`                                              | Checks membership                                          |
| `writeAndFlush`       | `(message: unknown, matcher?: ChannelMatcher \| null): void`               | Writes through each match's pipeline and flushes           |
| `broadcast`           | `(bytes: Uint8Array \| ByteBuf, matcher?: ChannelMatcher \| null): number` | Sends encoded bytes with `channel.send`, returns the count |
| `close`               | `(matcher?: ChannelMatcher \| null): Promise<void>`                        | Closes each match, settles once they're closed             |
| `ChannelGroup.except` | `static (excluded: Channel): ChannelMatcher`                               | Matches everyone but one                                   |

`writeAndFlush` hands each channel its own `duplicate()` of a `ByteBuf`. `broadcast` reads the bytes once and every member shares them, so don't change them afterwards.

### ServerBootstrap

| Member                            | Signature                                        | What it does                 |
| --------------------------------- | ------------------------------------------------ | ---------------------------- |
| `childHandler`                    | `(setup: ChannelSetup): this`                    | Setup for each connection    |
| `options`                         | `(options: ServerOptions): this`                 | Listening socket settings    |
| `childOptions`                    | `(options: SocketOptions): this`                 | Settings for each connection |
| `bind`                            | `(address: BindOptions): Promise<ServerChannel>` | Starts listening             |
| `ServerBootstrap.defaultHostname` | `static string`                                  | `'0.0.0.0'`                  |

#### ServerChannel

Every `bind` on a server resolves to one of these, `WebSocketServer` included.

| Member               | Signature                           | What it does                                                                                |
| -------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------- |
| `closed`             | `readonly Promise<void>`            | Settles once it stopped and every child closed                                              |
| `address`            | `get ServerAddress`                 | Host and port, or Unix path                                                                 |
| `hostname`           | `get string`                        | Bound host, throws on Unix sockets                                                          |
| `port`               | `get number`                        | Bound port, throws on Unix sockets                                                          |
| `isOpen`             | `get boolean`                       | False once closing starts                                                                   |
| `connections`        | `get number`                        | Open connections                                                                            |
| `channels`           | `get readonly Channel[]`            | Snapshot of open connections                                                                |
| `shutdownGracefully` | `(timeout?: number): Promise<void>` | Stops accepting, fires `ShutdownEvent`, closes any left after `timeout`, `10000` by default |
| `close`              | `(): Promise<void>`                 | Stops listening and closes children                                                         |

### Bootstrap

| Member    | Signature                                     | What it does          |
| --------- | --------------------------------------------- | --------------------- |
| `handler` | `(setup: ChannelSetup): this`                 | Setup for the channel |
| `options` | `(options: ClientOptions): this`              | Socket settings       |
| `connect` | `(address: ConnectOptions): Promise<Channel>` | Connects              |

#### ReconnectingClient

`new ReconnectingClient(bootstrap: Bootstrap, address: ConnectOptions, options?: ReconnectOptions, events?: ReconnectEvents)`

| Member           | Signature              | What it does                     |
| ---------------- | ---------------------- | -------------------------------- |
| `channel`        | `get Channel \| null`  | Current channel, or null         |
| `isRunning`      | `get boolean`          | Started and not given up         |
| `start`          | `(): Promise<Channel>` | Connects and keeps reconnecting  |
| `waitForChannel` | `(): Promise<Channel>` | Current channel, or the next one |
| `stop`           | `(): Promise<void>`    | Stops retrying and closes        |

### DatagramBootstrap

| Member                               | Signature                                                     | What it does                |
| ------------------------------------ | ------------------------------------------------------------- | --------------------------- |
| `handler`                            | `(setup: ChannelSetup<DatagramChannel>): this`                | Setup for the channel       |
| `options`                            | `(options: ChannelOptions): this`                             | Channel settings            |
| `bind`                               | `(options?: DatagramBindOptions): Promise<DatagramChannel>`   | Binds a socket for any peer |
| `connect`                            | `(options: DatagramConnectOptions): Promise<DatagramChannel>` | Binds a socket for one peer |
| `DatagramBootstrap.defaultHostname`  | `static string`                                               | `'0.0.0.0'`                 |
| `DatagramBootstrap.defaultHostname6` | `static string`                                               | `'::'`                      |

### DatagramChannel

Extends `Channel`. Writes take a `DatagramPacket`, or plain bytes on a connected channel, and a flush sends the queued packets in one batch. Packets over `maxPendingBytes` are dropped and counted, and the channel stays open.

| Member           | Signature                                                                        | What it does                                         |
| ---------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `localAddress`   | `get PacketAddress`                                                              | Bound host and port                                  |
| `isConnected`    | `get boolean`                                                                    | Tied to one peer                                     |
| `droppedPackets` | `get number`                                                                     | Packets thrown away on a full queue or a failed send |
| `sendMany`       | `(content: ByteBuf \| Uint8Array, recipients: readonly PacketAddress[]): number` | One payload to many peers in one syscall             |
| `setBroadcast`   | `(enabled: boolean): this`                                                       | Allows broadcast addresses                           |
| `setTtl`         | `(ttl: number): this`                                                            | Sets the hop limit                                   |
| `joinGroup`      | `(group: string, interfaceAddress?: string \| null): boolean`                    | Joins a multicast group                              |
| `leaveGroup`     | `(group: string, interfaceAddress?: string \| null): boolean`                    | Leaves a multicast group                             |

`DatagramPacket` is `new DatagramPacket(content: ByteBuf | Uint8Array | string, recipient?: PacketAddress | null, sender?: PacketAddress | null)`, with `content`, `recipient`, `sender` and `reply(content)`, which addresses a new packet to the sender.

### ReliableBootstrap

| Member           | Signature                                                 | What it does                     |
| ---------------- | --------------------------------------------------------- | -------------------------------- |
| `options`        | `(options: ReliableSettings): this`                       | Protocol settings                |
| `channelOptions` | `(options: ChannelOptions): this`                         | Channel settings                 |
| `handler`        | `(setup: ChannelSetup<DatagramChannel>): this`            | Setup after the reliable handler |
| `bind`           | `(address: DatagramBindOptions): Promise<ReliableServer>` | Starts a server                  |
| `connect`        | `(server: PacketAddress): Promise<ReliableClient>`        | Connects to a server             |

#### ReliableHandler

| Member                            | Signature                       | What it does                             |
| --------------------------------- | ------------------------------- | ---------------------------------------- |
| `connected`                       | `get Promise<ReliablePeer>`     | Server peer, on a client                 |
| `peers`                           | `get ReadonlySet<ReliablePeer>` | Every known peer                         |
| `publicKey`                       | `get Uint8Array \| null`        | Own public key, or null                  |
| `snapshot`                        | `(): HandlerSnapshot`           | Totals so far                            |
| `ReliableHandler.generateKeyPair` | `static (): KeyPair`            | New key pair for a fixed server identity |
| `ReliableHandler.defaultLanes`    | `static readonly LaneOptions[]` | Reliable ordered, then unreliable        |
| `ReliableHandler.connectInterval` | `static number`                 | `100` ms between connect packets         |

### ReliablePeer

| Member           | Signature                                                        | What it does                                      |
| ---------------- | ---------------------------------------------------------------- | ------------------------------------------------- |
| `address`        | `readonly PacketAddress`                                         | Peer address                                      |
| `salt`           | `readonly number`                                                | Random number the client picked for the handshake |
| `session`        | `number`                                                         | Session id                                        |
| `state`          | `PeerState`                                                      | Where it is in its life                           |
| `stats`          | `readonly PeerStats`                                             | Packet and resend counters                        |
| `lastReceivedAt` | `number`                                                         | Last packet in                                    |
| `lastSentAt`     | `number`                                                         | Last packet out                                   |
| `restingIn`      | `number`                                                         | Timer slot the handler next wakes it in, or -1    |
| `failed`         | `boolean`                                                        | A message ran out of resends                      |
| `closing`        | `boolean`                                                        | True once `close` has been called                 |
| `data`           | `unknown`                                                        | Your own data                                     |
| `cipher`         | `PacketCipher \| null`                                           | Packet cipher, or null                            |
| `rtt`            | `get number`                                                     | Smoothed round trip in ms                         |
| `send`           | `(lane: number, content: ByteBuf \| Uint8Array \| string): void` | Queues a message on a lane                        |
| `close`          | `(): void`                                                       | Hangs up on the next tick                         |
| `snapshot`       | `(): PeerSnapshot`                                               | Current counters and send state                   |
| `receive`        | `(bytes: Uint8Array, now: number, out: ReliableMessage[]): void` | Handler hook for a data packet                    |
| `pack`           | `(now: number, out: Uint8Array[], force: boolean): void`         | Handler hook that builds packets                  |
| `isDue`          | `(now: number): boolean`                                         | Whether this tick has anything to do for it       |
| `quietUntil`     | `get number`                                                     | When a tick next has work, 0 for now              |
| `hasWork`        | `get boolean`                                                    | Has something to send now                         |
| `owesAck`        | `get boolean`                                                    | Waiting to send an ack                            |

`ReliableMessage` has `peer`, `lane`, `content` and `reply(content)`, which sends back on the same lane.

### WebSocketBootstrap

| Member                                        | Signature                                                   | What it does              |
| --------------------------------------------- | ----------------------------------------------------------- | ------------------------- |
| `childHandler`                                | `(setup: ChannelSetup<WebSocketChannel>): this`             | Setup for each socket     |
| `options`                                     | `(options: WebSocketBootstrapOptions): this`                | Server settings           |
| `childOptions`                                | `(options: ChannelOptions): this`                           | Settings for each channel |
| `bind`                                        | `(address: WebSocketBindOptions): Promise<WebSocketServer>` | Starts listening          |
| `WebSocketBootstrap.defaultMaxPayloadLength`  | `static number`                                             | `1048576`                 |
| `WebSocketBootstrap.defaultBackpressureLimit` | `static number`                                             | `16777216`                |

### WebSocketServer

Extends `ServerChannel` and has everything listed there as well as these.

| Member            | Signature                                                           | What it does                 |
| ----------------- | ------------------------------------------------------------------- | ---------------------------- |
| `channels`        | `get readonly WebSocketChannel[]`                                   | Snapshot of open channels    |
| `publish`         | `(topic: string, content: ByteBuf \| Uint8Array \| string): number` | Sends to everyone on a topic |
| `subscriberCount` | `(topic: string): number`                                           | Sockets on a topic           |

### WebSocketChannel

Extends `Channel`. Writes take frames, strings, `Uint8Array` or `ByteBuf`, and queued messages count towards `maxPendingBytes` as on any channel.

| Member           | Signature                                                           | What it does                        |
| ---------------- | ------------------------------------------------------------------- | ----------------------------------- |
| `data`           | `get unknown`                                                       | Data from the upgrade hook, or null |
| `uri`            | `get string`                                                        | Requested path and query            |
| `bufferedAmount` | `get number`                                                        | Bytes queued in Bun                 |
| `subscribe`      | `(topic: string): boolean`                                          | Joins a topic                       |
| `unsubscribe`    | `(topic: string): boolean`                                          | Leaves a topic                      |
| `isSubscribed`   | `(topic: string): boolean`                                          | Checks a topic                      |
| `publish`        | `(topic: string, content: ByteBuf \| Uint8Array \| string): number` | Sends to everyone else on a topic   |
| `receiveText`    | `(text: string): void`                                              | Transport hook for a text message   |
| `receiveBinary`  | `(bytes: Uint8Array): void`                                         | Transport hook for a binary message |

### Gateway

| Member            | Signature                                               | What it does                                          |
| ----------------- | ------------------------------------------------------- | ----------------------------------------------------- |
| `constructor`     | `(link: ShardLink)`                                     | Listens for publishes from other shards               |
| `subscribe`       | `(channel: Channel, topic: string): void`               | Puts a local channel on a topic                       |
| `unsubscribe`     | `(channel: Channel, topic: string): boolean`            | Takes a local channel off a topic                     |
| `isSubscribed`    | `(channel: Channel, topic: string): boolean`            | Checks a local channel                                |
| `subscriberCount` | `(topic: string): number`                               | Local channels on a topic                             |
| `topicCount`      | `get number`                                            | Topics with local subscribers                         |
| `stats`           | `get GatewayStats`                                      | Counts since it was made                              |
| `publish`         | `(topic: string, bytes: Uint8Array \| ByteBuf): number` | Sends to shards on the topic, returns the local count |
| `close`           | `(): void`                                              | Stops listening and frees the link                    |
