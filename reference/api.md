---
title: Netify API reference
description: 'Every export of @netifyjs/netify grouped by area, with the main classes listed member by member.'
---

# API

Everything imports from `@netifyjs/netify`. Settings types are in [Options](/reference/options).

Each area also has an entry point of its own, which loads less code at startup:

```ts
import { ServerBootstrap } from '@netifyjs/netify/tcp'
import { LineBasedFrameDecoder, StringDecoder } from '@netifyjs/netify/codec'
```

The entry points are `buffer`, `channel`, `cluster`, `codec`, `errors`, `handler`, `http`, `inspection`, `logger`, `probe`, `quantizer`, `reliable`, `runtime`, `shard`, `shutdown`, `tcp`, `udp`, `websocket` and `worker`. You can mix them with the main import, because both give you the same classes.

## Exports

### Bootstraps

See [How it works](/guide/how-it-works) and [TCP](/transports/tcp).

| Export                 | Kind  | What it is                                          |
| ---------------------- | ----- | --------------------------------------------------- |
| `ServerBootstrap`      | Class | Builds and binds a TCP or Unix socket server        |
| `ServerChannel`        | Class | A listening server and its child channels           |
| `Bootstrap`            | Class | Builds and connects a TCP or Unix client            |
| `ReconnectingClient`   | Class | Client that reconnects with backoff                 |
| `Dispatcher`           | Class | Bun socket handler that gives each socket a channel |
| `ServerAddress`        | Type  | Host and port, or Unix path, of a server            |
| `BindOptions`          | Type  | `TcpBindOptions \| UnixBindOptions`                 |
| `TcpBindOptions`       | Type  | Host and port to listen on                          |
| `UnixBindOptions`      | Type  | Unix socket path to listen on                       |
| `ConnectOptions`       | Type  | `TcpConnectOptions \| UnixConnectOptions`           |
| `TcpConnectOptions`    | Type  | Host and port to connect to                         |
| `UnixConnectOptions`   | Type  | Unix socket path to connect to                      |
| `ServerOptions`        | Type  | Settings for the listening socket                   |
| `ServerChannelOptions` | Type  | Optional hooks for `ServerChannel`, like TLS reload |
| `DrainOptions`         | Type  | Timeout and abort signal for `ServerChannel.drain`  |
| `ClientOptions`        | Type  | Socket settings for a client, with TLS and timeout  |
| `ConnectCallOptions`   | Type  | Per-call abort signal and pre-handler setup         |
| `SocketOptions`        | Type  | Settings for each TCP connection                    |
| `ReconnectOptions`     | Type  | Backoff settings for `ReconnectingClient`           |
| `ReconnectEvents`      | Type  | Connect, disconnect and retry callbacks             |
| `DispatcherEvents`     | Type  | Callbacks a `Dispatcher` reports to                 |
| `SocketData`           | Type  | `Channel \| undefined`, the data on a Bun socket    |

### Shutdown

See [Shut down cleanly](/recipes/shutdown).

| Export            | Kind  | What it is                                           |
| ----------------- | ----- | ---------------------------------------------------- |
| `Shutdown`        | Class | Watches process signals and drains or closes targets |
| `ShutdownOptions` | Type  | Timeout, signals, error hook and exit behaviour      |
| `ShutdownTarget`  | Type  | Resource with `close()` and optional `drain()`       |

### Buffers

See [ByteBuf](/guide/bytebuf) and [Game servers](/scaling/games#packing-state).

| Export             | Kind  | What it is                                     |
| ------------------ | ----- | ---------------------------------------------- |
| `ByteBuf`          | Class | Growable buffer with reader and writer indexes |
| `ByteBufPool`      | Class | Free list that pooled buffers go back to       |
| `BitReader`        | Class | Reads values a few bits at a time              |
| `BitWriter`        | Class | Writes values a few bits at a time             |
| `Quantizer`        | Class | Packs a number range into a fixed bit width    |
| `Endian`           | Type  | `'big' \| 'little'`                            |
| `QuantizerOptions` | Type  | Range and bit width for a `Quantizer`          |

### Queues

| Export             | Kind  | What it is                                       |
| ------------------ | ----- | ------------------------------------------------ |
| `RingQueue`        | Class | Power-of-two circular queue with O(1) push/shift |
| `RingQueueOptions` | Type  | Initial capacity settings for `RingQueue`        |

### Channels

See [How it works](/guide/how-it-works) and [Pipeline](/guide/pipeline).

| Export                | Kind  | What it is                                               |
| --------------------- | ----- | -------------------------------------------------------- |
| `Channel`             | Class | One connection and its pipeline                          |
| `ShutdownEvent`       | Class | Fired on each channel by `shutdownGracefully`            |
| `Pipeline`            | Class | Ordered chain of handlers on a channel                   |
| `HandlerContext`      | Class | A handler's link in the pipeline                         |
| `ChannelGroup`        | Class | Set of channels for broadcasting                         |
| `ChannelGroupOptions` | Type  | Slow consumer policy settings for a `ChannelGroup`       |
| `SlowConsumerGuard`   | Class | Drops or closes channels whose outbound queue is full    |
| `SlowConsumerOptions` | Type  | Policy, drop cap and callback for backed-up channels     |
| `SlowConsumerPolicy`  | Type  | `'queue' \| 'drop' \| 'close'`                           |
| `AttributeKey`        | Class | Typed key for per channel state                          |
| `AttributeMap`        | Class | Per channel state store                                  |
| `QueueFullError`      | Class | Raised once a channel holds more than `maxPendingBytes`  |
| `SocketTransport`     | Class | `Transport` over a TCP or Unix socket                    |
| `StreamOutbound`      | Class | Outbound side of a stream socket, the default            |
| `FlushScheduler`      | Class | Sends flushes at the end of a read or turn               |
| `ChannelOptions`      | Type  | Logger, write limits and outbound side for a channel     |
| `ChannelSetup`        | Type  | Function that builds a channel's pipeline                |
| `ChannelMatcher`      | Type  | Picks channels in a `ChannelGroup`                       |
| `Transport`           | Type  | The socket under a channel                               |
| `Outbound`            | Type  | Where a channel's outgoing bytes wait for the socket     |
| `OutboundFactory`     | Type  | Builds an `Outbound` for a transport                     |
| `OutboundLimits`      | Type  | Water marks, pending cap and flush delay for an outbound |
| `OutboundEvents`      | Type  | Writability and failure callbacks an outbound reports to |
| `Flushable`           | Type  | Anything with a `send` that `FlushScheduler` can call    |

### Handlers

See [Handlers](/guide/handlers).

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

See [Safety limits](/scaling/safety), [Metrics](/scaling/metrics) and [Worker threads](/scaling/workers).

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
| `PrometheusOptions`            | Type  | Prefix and labels for `prometheus()`        |
| `TrafficShapingOptions`        | Type  | Limits for the traffic shaping handlers     |

### Codecs

See [Codecs](/guide/codecs).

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
| `CompressionCodec`             | Class | Compresses and decompresses framed `ByteBuf` frames |
| `ProxyProtocolHandler`         | Class | Decodes HAProxy PROXY v1 and v2 headers             |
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
| `CompressionAlgorithm`         | Type  | `'zstd' \| 'gzip'`                                  |
| `CompressionOptions`           | Type  | Algorithm, threshold and safety caps                |
| `ProxyProtocolOptions`         | Type  | Trusted proxy CIDRs and header limit                |
| `ProxyAddress`                 | Type  | Client and destination addresses from PROXY header  |

### HTTP codecs

HTTP/1.1 codecs and messages. See [HTTP](/transports/http).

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
| `HttpCompressionHandler` | Class | Negotiates `Accept-Encoding` and compresses      |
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
| `HttpDecoderOptions`     | Type  | Line, header, trailer and chunk limits           |
| `HttpServerCodecOptions` | Type  | Decoder limits plus keep-alive and request caps  |
| `HttpCompressionOptions` | Type  | Algorithms, size threshold and level             |
| `HttpObject`             | Type  | `HttpMessage \| HttpContent`                     |
| `FullHttpMessage`        | Type  | `FullHttpRequest \| FullHttpResponse`            |
| `ContentSource`          | Type  | `ByteBuf \| Uint8Array \| string`                |
| `HeaderEntry`            | Type  | A name and value pair                            |
| `HeaderValue`            | Type  | `string \| number`                               |

### WebSocket codecs

For a TCP pipeline. See [WebSocket](/transports/websocket#the-websocket-codec).

| Export                           | Kind     | What it is                                         |
| -------------------------------- | -------- | -------------------------------------------------- |
| `WebSocketServerProtocolHandler` | Class    | Server handshake and control frames                |
| `WebSocketClientProtocolHandler` | Class    | Client handshake and control frames                |
| `WebSocketProtocolHandler`       | Class    | Base for both protocol handlers                    |
| `WebSocketFrameDecoder`          | Class    | Bytes to frames                                    |
| `WebSocketFrameEncoder`          | Class    | Frames to bytes                                    |
| `WebSocketFrame`                 | Class    | Base for every frame                               |
| `TextWebSocketFrame`             | Class    | Text frame                                         |
| `BinaryWebSocketFrame`           | Class    | Binary frame                                       |
| `ContinuationWebSocketFrame`     | Class    | Next piece of a fragmented message                 |
| `CloseWebSocketFrame`            | Class    | Close frame with status and reason                 |
| `PingWebSocketFrame`             | Class    | Ping frame                                         |
| `PongWebSocketFrame`             | Class    | Pong frame                                         |
| `WebSocketHandshakeComplete`     | Class    | User event fired after the upgrade                 |
| `WebSocketUpgrade`               | Class    | Swaps the HTTP codec for frame codecs              |
| `WebSocketKey`                   | Class    | `Sec-WebSocket-Key` and its accept value           |
| `WebSocketCloseStatus`           | Class    | Close codes, with constants like `NORMAL_CLOSURE`  |
| `CorruptedFrameError`            | Class    | Raised on a bad frame, with a close code           |
| `HandshakeError`                 | Class    | Raised when the upgrade fails                      |
| `WebSocketOpcode`                | Constant | Frame opcodes by name                              |
| `WebSocketOpcodeValue`           | Type     | One of the `WebSocketOpcode` values                |
| `WebSocketServerOptions`         | Type     | Path, origins, subprotocols, ping and frame caps   |
| `WebSocketClientOptions`         | Type     | URL, subprotocols, headers, ping and frame caps    |
| `WebSocketProtocolOptions`       | Type     | Shared ping behaviour for protocol handlers        |
| `WebSocketDecoderOptions`        | Type     | Masking rule, frame cap and fragmented message cap |
| `WebSocketEncoderOptions`        | Type     | Masking rule                                       |
| `FrameSource`                    | Type     | `ByteBuf \| Uint8Array \| string`                  |

### Datagrams

See [UDP](/transports/udp).

| Export                   | Kind  | What it is                            |
| ------------------------ | ----- | ------------------------------------- |
| `DatagramBootstrap`      | Class | Builds and binds a UDP channel        |
| `DatagramChannel`        | Class | Channel over a UDP socket             |
| `DatagramPacket`         | Class | Payload with sender and recipient     |
| `DatagramBindOptions`    | Type  | Local host and port                   |
| `DatagramConnectOptions` | Type  | Remote host and port, plus local ones |
| `PacketAddress`          | Type  | Host and port of a packet             |

### Reliable UDP

See [Reliable UDP](/transports/reliable).

| Export               | Kind  | What it is                                                                             |
| -------------------- | ----- | -------------------------------------------------------------------------------------- |
| `ReliableBootstrap`  | Class | Binds a reliable server or connects a client                                           |
| `ReliableHandler`    | Class | Pipeline handler that runs the protocol                                                |
| `ReliablePeer`       | Class | One connected peer                                                                     |
| `ReliableMessage`    | Class | A message from a peer on a lane                                                        |
| `SendQueueFullError` | Class | Thrown by `send` once a lane is at `maxQueuedBytes`                                    |
| `PeerConnected`      | Class | User event when a peer connects                                                        |
| `PeerDisconnected`   | Class | User event when a peer leaves                                                          |
| `ReliableOptions`    | Type  | Every setting for `ReliableHandler`                                                    |
| `ReliableSettings`   | Type  | `ReliableOptions` without `role` and `server`                                          |
| `ReliableRole`       | Type  | `'server' \| 'client'`                                                                 |
| `ReliableServer`     | Type  | Channel and handler from `bind`                                                        |
| `ReliableClient`     | Type  | Channel, handler and peer from `connect`                                               |
| `LaneOptions`        | Type  | Delivery mode for a lane                                                               |
| `Delivery`           | Type  | `'reliable-ordered' \| 'reliable-unordered' \| 'unreliable-sequenced' \| 'unreliable'` |
| `EncryptionOptions`  | Type  | Key pair and expected server key                                                       |
| `KeyPair`            | Type  | X25519 public and private key                                                          |
| `SimulateOptions`    | Type  | Fake loss, latency, jitter and duplicates                                              |
| `DisconnectReason`   | Type  | `'closed' \| 'timeout' \| 'resends' \| 'local'`                                        |
| `PeerState`          | Type  | `'connecting' \| 'connected' \| 'closed'`                                              |
| `PeerStats`          | Type  | Packet and resend counters                                                             |
| `PeerSnapshot`       | Type  | Counts from `peer.snapshot()`                                                          |
| `HandlerSnapshot`    | Type  | Totals from `handler.snapshot()`                                                       |

### WebSocket server

Built on `Bun.serve`. See [WebSocket](/transports/websocket).

| Export                      | Kind  | What it is                                |
| --------------------------- | ----- | ----------------------------------------- |
| `WebSocketBootstrap`        | Class | Builds and binds a WebSocket server       |
| `WebSocketServer`           | Class | A running server and its channels         |
| `WebSocketChannel`          | Class | Channel over a Bun `ServerWebSocket`      |
| `WebSocketBootstrapOptions` | Type  | Path, TLS, limits and upgrade hook        |
| `WebSocketBindOptions`      | Type  | Host and port to listen on                |
| `WebSocketReloadOptions`    | Type  | Restart hooks for `WebSocketServer`       |
| `UpgradeHandler`            | Type  | Decides whether to accept an upgrade      |
| `UpgradeVerdict`            | Type  | Accept with data, or refuse with a status |

### Workers

See [Worker threads](/scaling/workers).

| Export               | Kind  | What it is                                |
| -------------------- | ----- | ----------------------------------------- |
| `WorkerPool`         | Class | Runs jobs on a pool of threads            |
| `WorkerService`      | Class | Answers pool jobs inside a thread         |
| `WorkerGroup`        | Class | Starts the same script on several threads |
| `SharedRingBuffer`   | Class | Lock-free SPSC byte-frame ring over SAB   |
| `WorkerPoolOptions`  | Type  | Script, thread count and queue limit      |
| `WorkerPoolStats`    | Type  | Counts from `pool.stats`                  |
| `WorkerGroupOptions` | Type  | Script, thread count and shared memory    |
| `WorkerGroupStats`   | Type  | Counts from `group.stats`                 |
| `SharedRingOptions`  | Type  | Capacity settings for `SharedRingBuffer`  |
| `WorkerTask`         | Type  | Function a `WorkerService` runs           |
| `WorkerRequest`      | Type  | Job sent to a thread                      |
| `WorkerReply`        | Type  | Answer from a thread                      |

### Cluster

See [Clustering](/scaling/clustering).

| Export           | Kind  | What it is                                  |
| ---------------- | ----- | ------------------------------------------- |
| `Cluster`        | Class | Starts, stops and reloads worker processes  |
| `RestartPolicy`  | Class | Backoff for bringing crashed workers back   |
| `ClusterOptions` | Type  | Script, worker count, restarts and timeouts |
| `ClusterStats`   | Type  | Counts from `cluster.stats`                 |
| `ClusterWorker`  | Type  | One worker from `cluster.workers`           |
| `ReloadOrder`    | Type  | `'start-first' \| 'stop-first'`             |

### Sharding

See [Sharding](/scaling/sharding).

| Export               | Kind  | What it is                                             |
| -------------------- | ----- | ------------------------------------------------------ |
| `ShardMap`           | Class | Maps zones to shards and ports                         |
| `ShardMapOptions`    | Type  | Shard count and first port                             |
| `ShardLink`          | Class | Messages and requests between shards                   |
| `ShardMembers`       | Type  | `link.members`, the shards in the cluster right now    |
| `ShardConnection`    | Type  | One link from `link.members.connections`               |
| `ShardEvents`        | Type  | `link.events`, joins, leaves, losses and the close     |
| `ShardHandoffs`      | Type  | `link.handoffs`, players on their way to another shard |
| `ShardBytes`         | Type  | `link.bytes`, raw bytes sent without a clone           |
| `ShardDownError`     | Class | The shard asked isn't running                          |
| `NoHandlerError`     | Class | The shard asked has no handler for the topic           |
| `ShardLinkOptions`   | Type  | Id, peers, timeouts and message size                   |
| `ShardLinkStats`     | Type  | Counts from `link.stats`                               |
| `ShardRouterStats`   | Type  | Counts from `router.stats`                             |
| `ShardPeer`          | Type  | Where a shard listens, TCP or Unix socket              |
| `ShardListener`      | Type  | Gets a message from another shard                      |
| `ShardBytesListener` | Type  | Gets raw bytes from another shard                      |
| `ShardResponder`     | Type  | Answers a request from another shard                   |
| `Gateway`            | Class | Topics with subscribers on any shard                   |
| `GatewayStats`       | Type  | Counts from `gateway.stats`                            |
| `ShardRouter`        | Class | Routes key-addressed requests, sends and scatter calls |
| `ShardRouterOptions` | Type  | Link, slots or shards, retries and timeout settings    |
| `ShardRouteOptions`  | Type  | Per-call timeout and retry overrides for `ask`         |
| `ScatterOptions`     | Type  | Timeout and local inclusion toggle for `scatter`       |
| `ScatterResult`      | Type  | Per-shard success or error outcome from `scatter`      |
| `RouteHandler`       | Type  | Handler answering a key-routed `ask` request           |
| `ScatterHandler`     | Type  | Handler answering one shard's part of a `scatter` call |

### Inspection

See [Inspector](/production/inspector#build-your-own).

| Export             | Kind  | What it is                                                  |
| ------------------ | ----- | ----------------------------------------------------------- |
| `ListenerProbe`    | Class | Every connection of one server                              |
| `ConnectionProbe`  | Class | One connection up close                                     |
| `ProbedConnection` | Type  | Name, address, traffic, backlog and ping of one             |
| `ProbedHandler`    | Type  | Name and class of a handler, and whether it reads or writes |
| `ProbedThread`     | Type  | Connections, load and restarts of a connection thread       |
| `ProbedBytes`      | Type  | Start and size of one read or write                         |

### Health and probes

See [Health and metrics server](/scaling/metrics#health-and-metrics-server).

| Export               | Kind  | What it is                                                  |
| -------------------- | ----- | ----------------------------------------------------------- |
| `ProbeServer`        | Class | Internal HTTP server for `/livez`, `/readyz` and `/metrics` |
| `ProbeServerOptions` | Type  | Bind address, watched components, checks and route paths    |
| `ProbeCheck`         | Type  | Sync or async readiness predicate returning `boolean`       |

### Runtime

Netify picks `BunRuntime` on Bun and `NodeRuntime` on Node.js automatically. Swap in a custom `RuntimeAdapter` with `Runtime.use(adapter)`.

| Export               | Kind  | What it is                                                       |
| -------------------- | ----- | ---------------------------------------------------------------- |
| `Runtime`            | Class | Holds the active `RuntimeAdapter` and handles auto-detection     |
| `RuntimeAdapter`     | Type  | Contract for TCP, TLS, UDP, WebSocket, threads, spawns and bytes |
| `BunRuntime`         | Class | Built-in adapter backed by Bun's native sockets and APIs         |
| `NodeRuntime`        | Class | Built-in adapter backed by Node.js modules and Netify WebSocket  |
| `RuntimeBytesHelper` | Class | Shared binary, hash and text helpers across runtimes             |

### Logging

| Export                 | Kind  | What it is                                                |
| ---------------------- | ----- | --------------------------------------------------------- |
| `ConsoleLogger`        | Class | Default logger, writes to the console                     |
| `Logger`               | Type  | Anything with `debug` and `warn` methods that take fields |
| `LogFields`            | Type  | `Record<string, unknown>`                                 |
| `LogLevel`             | Type  | `'debug' \| 'info' \| 'warn' \| 'silent'`                 |
| `ConsoleLoggerOptions` | Type  | `level`, the quietest line printed                        |

Pino works too. Pass it as `logger` in `ChannelOptions`. The default level `'info'` hides debug lines.

## Classes

The signatures below leave out `public`. `get` marks a getter and `static` a static member.

### Channel

`new Channel(transport: Transport, options?: ChannelOptions)`. The bootstraps usually build it. Flushed bytes go out at the end of the current read or event loop turn. See [Writing](/guide/how-it-works#writing) and [Closing](/guide/how-it-works#closing).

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

`reserve`, `stagingBuffer` and `commit` are only safe where `context.writesToSocket` is true. Bytes handed to `receive` or `receiveBytes` belong to the channel from then on. Past `maxPendingBytes` the channel fails with a `QueueFullError` and closes.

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

`T` extends `ChannelHandler`. `get` returns a plain `ChannelHandler`, so use `find` or `instanceof` for the real type.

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

Inbound methods return `Outcome`. Netify doesn't wait on the promise, but a rejection goes to `exceptionCaught`. Outbound `write`, `flush` and `close` return `void`, and their throws go to `exceptionCaught` too. `handlerAdded` and `handlerRemoved` return `void`. See [Async work](/guide/handlers#async-work).

### Codec bases

These members are `protected`.

| Class                  | Member         | Signature                                                   | What it does                                                  |
| ---------------------- | -------------- | ----------------------------------------------------------- | ------------------------------------------------------------- |
| `ByteToMessageDecoder` | `decode`       | `(context: HandlerContext, input: ByteBuf, out: O[]): void` | Reads every whole message the input holds                     |
| `ByteToMessageDecoder` | `decodeLast`   | `(context: HandlerContext, input: ByteBuf, out: O[]): void` | Reads what's left once the peer is gone                       |
| `ByteToMessageDecoder` | `rewind`       | `(input: ByteBuf, message: O): boolean`                     | Moves the reader back to a decoded message not yet handed on  |
| `ByteToMessageDecoder` | `takeFrame`    | `(input: ByteBuf, size: number): ByteBuf`                   | Takes the next `size` bytes as a frame                        |
| `ByteToMessageDecoder` | `frameOf`      | `(input: ByteBuf, index: number, size: number): ByteBuf`    | A frame from any position in the input                        |
| `ByteToMessageDecoder` | `pendingBytes` | `get number`                                                | Bytes held until a message is complete                        |
| `MessageToByteEncoder` | `accepts`      | `(message: unknown): message is T`                          | Picks the messages it encodes                                 |
| `MessageToByteEncoder` | `encode`       | `(context: HandlerContext, message: T): ByteBuf`            | Turns a message into bytes                                    |
| `MessageToByteEncoder` | `measure`      | `(message: T): number`                                      | Most bytes a message can take, or -1 to skip writing in place |
| `MessageToByteEncoder` | `encodeInto`   | `(message: T, target: Uint8Array, offset: number): number`  | Writes a measured message in place, returns bytes used        |
| `MessageToByteEncoder` | `encodeTo`     | `(context: HandlerContext, message: T): void`               | Encodes and writes on, override to write several buffers      |

Pooled frames go back to the pool once `fireChannelRead` returns. `retain()` any you keep. `measure` and `encodeInto` are optional. With both, and `context.writesToSocket` true, the encoder writes straight into the staging bytes.

### Outbound

Only for custom transports. `ChannelOptions.outbound` takes an `OutboundFactory`, `(transport, limits, events) => Outbound`. `StreamOutbound.of` is the TCP default.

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

`StreamOutbound.stagingSize` is `65536`, the size of each shared staging block. `StreamOutbound.stagingLimit` is `4096`, the largest write copied into staging. Bigger ones are queued by reference. `FlushScheduler.shared` is the scheduler for every channel in a thread.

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

Each type has `getX(index)` and `setX(index, value)`, which leave the indexes alone, and `readX()` and `writeX(value)`, which move them. Multi-byte forms take an optional `endian`, `'big'` by default.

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

| Member                | Signature                                                                  | What it does                                                                  |
| --------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `size`                | `get number`                                                               | Member count                                                                  |
| `[Symbol.iterator]`   | `(): Iterator<Channel>`                                                    | Iterates the members                                                          |
| `add`                 | `(channel: Channel): this`                                                 | Adds a channel until it closes                                                |
| `remove`              | `(channel: Channel): boolean`                                              | Removes without closing                                                       |
| `has`                 | `(channel: Channel): boolean`                                              | Checks membership                                                             |
| `writeAndFlush`       | `(message: unknown, matcher?: ChannelMatcher \| null): void`               | Writes through each match's pipeline and flushes                              |
| `broadcast`           | `(bytes: Uint8Array \| ByteBuf, matcher?: ChannelMatcher \| null): number` | Sends encoded bytes with `channel.send`, returns the count                    |
| `broadcastWhere`      | `(bytes: Uint8Array \| ByteBuf, predicate: ChannelMatcher): number`        | Sends encoded bytes to active members matching `predicate`, returns the count |
| `close`               | `(matcher?: ChannelMatcher \| null): Promise<void>`                        | Closes each match, settles once they're closed                                |
| `ChannelGroup.except` | `static (excluded: Channel): ChannelMatcher`                               | Matches everyone but one                                                      |

`writeAndFlush` gives each channel its own `duplicate()` of a `ByteBuf`. `broadcast` shares one copy, so don't change it afterwards.

### ServerBootstrap

| Member                            | Signature                                        | What it does                 |
| --------------------------------- | ------------------------------------------------ | ---------------------------- |
| `childHandler`                    | `(setup: ChannelSetup): this`                    | Setup for each connection    |
| `options`                         | `(options: ServerOptions): this`                 | Listening socket settings    |
| `childOptions`                    | `(options: SocketOptions): this`                 | Settings for each connection |
| `bind`                            | `(address: BindOptions): Promise<ServerChannel>` | Starts listening             |
| `ServerBootstrap.defaultHostname` | `static string`                                  | `'0.0.0.0'`                  |

#### ServerChannel

Every server `bind` resolves to one, `WebSocketServer` included.

| Member                              | Signature                                 | What it does                                                                           |
| ----------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------- |
| `closed`                            | `readonly Promise<void>`                  | Settles once it stopped and every child closed                                         |
| `address`                           | `get ServerAddress`                       | Host and port, or Unix path                                                            |
| `hostname`                          | `get string`                              | Bound host, throws on Unix sockets                                                     |
| `port`                              | `get number`                              | Bound port, throws on Unix sockets                                                     |
| `isOpen`                            | `get boolean`                             | False once closing starts                                                              |
| `isDraining`                        | `get boolean`                             | True while `drain` or `shutdownGracefully` is running                                  |
| `connections`                       | `get number`                              | Open connections                                                                       |
| `channels`                          | `get readonly Channel[]`                  | Snapshot of open connections                                                           |
| `probe`                             | `(): ListenerProbe`                       | Looks at every connection up close                                                     |
| `drain`                             | `(options?: DrainOptions): Promise<void>` | Stops accepting, fires `ShutdownEvent` and waits up to timeout or abort before closing |
| `shutdownGracefully`                | `(timeout?: number): Promise<void>`       | Calls `drain({ timeout })`, `10000` by default                                         |
| `reloadTls`                         | `(tls: TLSOptions): Promise<void>`        | Swaps TLS certificates for new connections while open channels stay alive              |
| `close`                             | `(): Promise<void>`                       | Stops listening and closes children                                                    |
| `ServerChannel.defaultDrainTimeout` | `static number`                           | `5000`                                                                                 |

### Bootstrap

| Member    | Signature                                                                                           | What it does                                              |
| --------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `handler` | `(setup: ChannelSetup): this`                                                                       | Setup for the channel                                     |
| `options` | `(options: ClientOptions): this`                                                                    | Socket settings                                           |
| `connect` | `(address: ConnectOptions, options?: ConnectCallOptions \| ChannelSetup \| null): Promise<Channel>` | Connects, with optional abort signal or pre-handler setup |

#### ReconnectingClient

`new ReconnectingClient(bootstrap: Bootstrap, address: ConnectOptions, options?: ReconnectOptions, events?: ReconnectEvents)`

| Member                  | Signature                                               | What it does                                       |
| ----------------------- | ------------------------------------------------------- | -------------------------------------------------- |
| `channel`               | `get Channel \| null`                                   | Current channel, or null                           |
| `isRunning`             | `get boolean`                                           | Started and not given up                           |
| `target`                | `get ConnectOptions`                                    | Where it connects to now                           |
| `attributes`            | `readonly AttributeMap`                                 | State that outlives each connection                |
| `start`                 | `(): Promise<Channel>`                                  | Connects and keeps reconnecting                    |
| `waitForChannel`        | `(): Promise<Channel>`                                  | Current channel, or the next one                   |
| `redirect`              | `(address: ConnectOptions): void`                       | Hangs up and connects somewhere else straight away |
| `stop`                  | `(): Promise<void>`                                     | Stops retrying and closes                          |
| `ReconnectingClient.of` | `static (channel: Channel): ReconnectingClient \| null` | The client that opened a channel                   |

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

Extends `Channel`. Writes take a `DatagramPacket`, or bytes on a connected channel. A flush sends queued packets in one batch. Packets over `maxPendingBytes` are dropped and counted, and the channel stays open.

| Member           | Signature                                                                        | What it does                                         |
| ---------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `localAddress`   | `get PacketAddress`                                                              | Bound host and port                                  |
| `isConnected`    | `get boolean`                                                                    | Tied to one peer                                     |
| `droppedPackets` | `get number`                                                                     | Packets thrown away on a full queue or a failed send |
| `probe`          | `(): ListenerProbe`                                                              | Looks at every peer up close, or at the socket       |
| `threads`        | `(): readonly ProbedThread[]`                                                    | How each of its connection threads is doing          |
| `sendMany`       | `(content: ByteBuf \| Uint8Array, recipients: readonly PacketAddress[]): number` | One payload to many peers in one syscall             |
| `setBroadcast`   | `(enabled: boolean): this`                                                       | Allows broadcast addresses                           |
| `setTtl`         | `(ttl: number): this`                                                            | Sets the hop limit                                   |
| `joinGroup`      | `(group: string, interfaceAddress?: string \| null): boolean`                    | Joins a multicast group                              |
| `leaveGroup`     | `(group: string, interfaceAddress?: string \| null): boolean`                    | Leaves a multicast group                             |

`new DatagramPacket(content: ByteBuf | Uint8Array | string, recipient?: PacketAddress | null, sender?: PacketAddress | null)` has `content`, `recipient`, `sender` and `reply(content)`, which addresses a packet to the sender.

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
| `session`        | `readonly number`                                                | Session id                                        |
| `state`          | `get PeerState`                                                  | Where it is in its life                           |
| `stats`          | `readonly PeerStats`                                             | Packet and resend counters                        |
| `lastReceivedAt` | `get number`                                                     | Last packet in                                    |
| `lastSentAt`     | `get number`                                                     | Last packet out                                   |
| `failed`         | `get boolean`                                                    | A message ran out of resends                      |
| `closing`        | `get boolean`                                                    | True once `close` or `finish` has been called     |
| `data`           | `unknown`                                                        | Your own data                                     |
| `rtt`            | `get number`                                                     | Smoothed round trip in ms                         |
| `send`           | `(lane: number, content: ByteBuf \| Uint8Array \| string): void` | Queues a message on a lane                        |
| `close`          | `(): void`                                                       | Hangs up on the next tick                         |
| `finish`         | `(timeout?: number): void`                                       | Hangs up once every message is acked              |
| `snapshot`       | `(): PeerSnapshot`                                               | Current counters and send state                   |

`ReliableMessage` has `peer`, `lane`, `content` and `reply(content)`, which answers on the same lane.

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

Extends `ServerChannel`.

| Member            | Signature                                                           | What it does                                                             |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `channels`        | `get readonly WebSocketChannel[]`                                   | Snapshot of open channels                                                |
| `publish`         | `(topic: string, content: ByteBuf \| Uint8Array \| string): number` | Sends to everyone on a topic                                             |
| `subscriberCount` | `(topic: string): number`                                           | Sockets on a topic                                                       |
| `reloadTls`       | `(tls: TLSOptions): Promise<void>`                                  | Swaps TLS certificates for new connections while open sockets stay alive |

### WebSocketChannel

Extends `Channel`. Writes take frames, strings, `Uint8Array` or `ByteBuf`. Queued messages count towards `maxPendingBytes`.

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

### ProxyProtocolHandler

Decodes one HAProxy PROXY v1 or v2 header from a trusted peer, stores the parsed `ProxyAddress` under `ProxyProtocolHandler.address` on the channel's attributes and removes itself from the pipeline.

| Member                                        | Signature                           | What it does                                               |
| --------------------------------------------- | ----------------------------------- | ---------------------------------------------------------- |
| `constructor`                                 | `(options: ProxyProtocolOptions)`   | Validates trusted proxy CIDRs and header limit             |
| `isTrusted`                                   | `(address: string): boolean`        | True when an IP matches a configured trusted proxy or CIDR |
| `ProxyProtocolHandler.address`                | `static AttributeKey<ProxyAddress>` | Channel attribute key holding the decoded proxy address    |
| `ProxyProtocolHandler.defaultMaxHeaderLength` | `static number`                     | `536`                                                      |

### CompressionCodec

Compresses outbound framed `ByteBuf` messages at or above `minBytes` and decompresses inbound ones using a 1-byte header flag (`0x00` raw, `0x01` compressed).

| Member                                         | Signature                        | What it does                              |
| ---------------------------------------------- | -------------------------------- | ----------------------------------------- |
| `constructor`                                  | `(options?: CompressionOptions)` | Sets algorithm, threshold and safety caps |
| `CompressionCodec.uncompressedFlag`            | `static number`                  | `0x00`                                    |
| `CompressionCodec.compressedFlag`              | `static number`                  | `0x01`                                    |
| `CompressionCodec.defaultMinBytes`             | `static number`                  | `256`                                     |
| `CompressionCodec.defaultMaxDecompressedBytes` | `static number`                  | `16777216`                                |
| `CompressionCodec.defaultMaxCompressionRatio`  | `static number`                  | `100`                                     |

### HttpCompressionHandler

Negotiates `Accept-Encoding` on inbound HTTP requests and compresses eligible outbound `FullHttpResponse` bodies, adding `Content-Encoding` and `Vary: Accept-Encoding`.

| Member                                     | Signature                                | What it does                          |
| ------------------------------------------ | ---------------------------------------- | ------------------------------------- |
| `constructor`                              | `(options?: HttpCompressionOptions)`     | Sets preference order, size and level |
| `HttpCompressionHandler.defaultAlgorithms` | `static readonly CompressionAlgorithm[]` | `['zstd', 'gzip']`                    |
| `HttpCompressionHandler.defaultMinBytes`   | `static number`                          | `512`                                 |

### MetricsHandler

Counts connections, bytes, messages and optional handler timing across every channel it's added to.

| Member        | Signature                               | What it does                                       |
| ------------- | --------------------------------------- | -------------------------------------------------- |
| `constructor` | `(options?: MetricsOptions)`            | Sets up counters and optional latency sampling     |
| `snapshot`    | `(): MetricsSnapshot`                   | Reads counters, rates and percentiles for a window |
| `prometheus`  | `(options?: PrometheusOptions): string` | Renders current metrics in Prometheus text format  |

### RingQueue

Power-of-two circular queue with amortised constant `push` and `shift`.

| Member                      | Signature                         | What it does                                         |
| --------------------------- | --------------------------------- | ---------------------------------------------------- |
| `constructor`               | `(options?: RingQueueOptions)`    | Creates an empty ring queue                          |
| `length`                    | `get number`                      | Items currently waiting in the queue                 |
| `isEmpty`                   | `get boolean`                     | True when empty                                      |
| `push`                      | `(value: T): void`                | Appends an item at the back                          |
| `shift`                     | `(): T \| undefined`              | Removes and returns the oldest item                  |
| `peek`                      | `(): T \| undefined`              | Returns the oldest item without removing it          |
| `at`                        | `(index: number): T \| undefined` | Item at a logical offset, supporting negative values |
| `clear`                     | `(): void`                        | Drops every item and clears its slot                 |
| `RingQueue.defaultCapacity` | `static number`                   | `16`                                                 |

### SharedRingBuffer

Lock-free single-producer single-consumer byte-frame ring over a `SharedArrayBuffer`.

| Member                             | Signature                                                | What it does                                                                    |
| ---------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `SharedRingBuffer.create`          | `static (options?: SharedRingOptions): SharedRingBuffer` | Allocates and initialises a fresh shared ring                                   |
| `SharedRingBuffer.from`            | `static (buffer: SharedArrayBuffer): SharedRingBuffer`   | Attaches to an existing ring created on another thread                          |
| `buffer`                           | `readonly SharedArrayBuffer`                             | Backing shared memory passed across threads                                     |
| `capacity`                         | `readonly number`                                        | Data region size in bytes                                                       |
| `readableBytes`                    | `get number`                                             | Ring bytes occupied between read and write positions                            |
| `writableBytes`                    | `get number`                                             | Ring bytes still free before hitting the full guard                             |
| `write`                            | `(bytes: Uint8Array): boolean`                           | Writes one frame, returning `false` if it doesn't fit                           |
| `read`                             | `(): Uint8Array \| null`                                 | Reads the next frame into a fresh array, or `null`                              |
| `readInto`                         | `(target: Uint8Array): number`                           | Copies into `target`, returning byte length, `-1` if empty or `-2` if too small |
| `notify`                           | `(count?: number): number`                               | Wakes waiters sleeping on the write offset                                      |
| `wait`                             | `(timeout?: number): 'ok' \| 'not-equal' \| 'timed-out'` | Blocks the calling thread while the ring is empty                               |
| `SharedRingBuffer.defaultCapacity` | `static number`                                          | `65536`                                                                         |
| `SharedRingBuffer.minCapacity`     | `static number`                                          | `64`                                                                            |
| `SharedRingBuffer.maxCapacity`     | `static number`                                          | `1073741824` (1 GiB)                                                            |

### Shutdown

Watches process signals and drains or closes targets in order within one timeout budget.

| Member                    | Signature                                                                          | What it does                                        |
| ------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------- |
| `Shutdown.watch`          | `static (targets: readonly ShutdownTarget[], options?: ShutdownOptions): Shutdown` | Attaches signal listeners for the given targets     |
| `isRunning`               | `get boolean`                                                                      | True while targets are draining or closing          |
| `isDone`                  | `get boolean`                                                                      | True once every target has finished                 |
| `run`                     | `(): Promise<void>`                                                                | Starts shutdown once and returns the shared promise |
| `stop`                    | `(): void`                                                                         | Detaches every signal listener from the process     |
| `Shutdown.defaultTimeout` | `static number`                                                                    | `5000`                                              |
| `Shutdown.defaultSignals` | `static readonly NodeJS.Signals[]`                                                 | `['SIGINT', 'SIGTERM']`                             |

### EventLoopMonitor

Samples event-loop lag and optional heap usage with hysteresis to detect server overload.

| Member                   | Signature                                                      | What it does                                               |
| ------------------------ | -------------------------------------------------------------- | ---------------------------------------------------------- |
| `EventLoopMonitor.start` | `static (options?: EventLoopMonitorOptions): EventLoopMonitor` | Creates and starts a monitor straight away                 |
| `isOverloaded`           | `get boolean`                                                  | True while lag or heap pressure is above the trip limit    |
| `isRunning`              | `get boolean`                                                  | True while the sampling timer is active                    |
| `lagMs`                  | `get number`                                                   | Smoothed event-loop lag in ms                              |
| `admit`                  | `readonly (address: string) => boolean`                        | Pre-bound admission callback for `ServerBootstrap.options` |
| `start`                  | `(): this`                                                     | Starts sampling                                            |
| `stop`                   | `(): void`                                                     | Stops sampling                                             |
| `resetPeak`              | `(): void`                                                     | Resets the recorded peak lag                               |
| `snapshot`               | `(): OverloadSnapshot`                                         | Current overload state, lag, heap and trip count           |

### OverloadHandler

Shared inbound handler that drops or closes non-exempt traffic while an `EventLoopMonitor` is overloaded.

| Member        | Signature                           | What it does                                        |
| ------------- | ----------------------------------- | --------------------------------------------------- |
| `constructor` | `(options: OverloadHandlerOptions)` | Configures monitor, action, exempt check and onShed |
| `shed`        | `get number`                        | Total inbound messages shed so far                  |

### ChannelPool

Bounded pool of reusable outbound channels built on `Bootstrap`.

| Member           | Signature                                                                        | What it does                                                |
| ---------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `ChannelPool.of` | `static (options: ChannelPoolOptions): ChannelPool`                              | Creates a bounded pool for one upstream address             |
| `isClosed`       | `get boolean`                                                                    | True once closing or draining starts                        |
| `stats`          | `get ChannelPoolStats`                                                           | Counts of total, idle, leased, connecting and waiting slots |
| `warm`           | `(): Promise<void>`                                                              | Pre-opens connections up to `min`                           |
| `acquire`        | `(options?: PoolAcquireOptions): Promise<Channel>`                               | Borrows an idle channel, dials a new one or waits           |
| `release`        | `(channel: Channel): void`                                                       | Hands a channel to the next waiter or returns it to idle    |
| `discard`        | `(channel: Channel): void`                                                       | Closes a tainted channel and frees its pool slot            |
| `withChannel`    | `<T>(task: (channel: Channel) => Promise<T> \| T, options?: PoolAcquireOptions)` | Borrows a channel for `task` and releases or discards it    |
| `drain`          | `(options?: { readonly timeout?: number }): Promise<void>`                       | Closes idle channels and waits for leases up to timeout     |
| `close`          | `(): Promise<void>`                                                              | Rejects waiters and closes every pooled channel             |

### ShardRouter

Routes key-addressed RPC, fire-and-forget messages and scatter-gather calls across shards over `ShardLink` with `ShardSlots` or `ShardMap`.

| Member           | Signature                                                                               | What it does                                                |
| ---------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `ShardRouter.of` | `static (options: ShardRouterOptions): ShardRouter`                                     | Builds a router bound to a link and ownership table         |
| `ownerOf`        | `(key: string \| number): number \| null`                                               | Shard currently owning `key`, or `null`                     |
| `owns`           | `(key: string \| number): boolean`                                                      | True when this shard owns `key`                             |
| `handle`         | `<T, R>(topic: string, handler: RouteHandler<T, R>): this`                              | Registers a handler for key-routed `ask` calls              |
| `on`             | `<T>(topic: string, listener: (data: T, from: number, key: string) => void): this`      | Registers a listener for key-routed `send` messages         |
| `handleScatter`  | `<T, R>(topic: string, handler: ScatterHandler<T, R>): this`                            | Registers a handler for cluster-wide `scatter` calls        |
| `ask`            | `<R>(key: string \| number, topic: string, data: unknown, options?: ShardRouteOptions)` | Sends a request to the owning shard, retrying on slot moves |
| `send`           | `(key: string \| number, topic: string, data: unknown): boolean`                        | Sends a fire-and-forget message to the owning shard         |
| `scatter`        | `<R>(topic: string, data: unknown, options?: ScatterOptions)`                           | Fans out a request in parallel across shards                |
| `close`          | `(): void`                                                                              | Detaches every handler and listener from the link           |

### ListenerProbe

Comes from `probe()` on a `ServerChannel`, `WebSocketServer` or `DatagramChannel`.

| Member        | Signature                        | What it does                                   |
| ------------- | -------------------------------- | ---------------------------------------------- |
| `transport`   | `ConnectionTransport`            | `tcp`, `unix`, `websocket` or `udp`            |
| `address`     | `string`                         | Where it listens                               |
| `connections` | `(): readonly ConnectionProbe[]` | Every open connection                          |
| `threads`     | `(): readonly ProbedThread[]`    | How each of its connection threads is doing    |
| `end`         | `(): void`                       | Lets go of every connection and stops its taps |

### ConnectionProbe

| Member     | Signature                           | What it does                                                    |
| ---------- | ----------------------------------- | --------------------------------------------------------------- |
| `id`       | `number`                            | Number no other connection in the process has                   |
| `source`   | `Channel \| ReliablePeer`           | The connection itself                                           |
| `read`     | `(scale: number): ProbedConnection` | Bytes since the last call times `scale`, and how it's doing now |
| `handlers` | `(): ProbedHandler[]`               | Its pipeline, socket end first                                  |
| `tap`      | `(): void`                          | Starts keeping its last 100 reads and writes                    |
| `untap`    | `(): void`                          | Stops keeping them                                              |
| `bytes`    | `get readonly ProbedBytes[]`        | What it kept, newest first                                      |

### ProbeServer

Internal HTTP server serving liveness, readiness and Prometheus metrics.

| Member              | Signature                                                    | What it does                                         |
| ------------------- | ------------------------------------------------------------ | ---------------------------------------------------- |
| `ProbeServer.start` | `static (options: ProbeServerOptions): Promise<ProbeServer>` | Starts the HTTP probe server and resolves once bound |
| `port`              | `get number`                                                 | Bound TCP port                                       |
| `hostname`          | `get string`                                                 | Bound interface address                              |
| `isOpen`            | `get boolean`                                                | True while still accepting probe connections         |
| `close`             | `(): Promise<void>`                                          | Stops accepting and closes open probe connections    |

### SlowConsumerGuard

Enforces drop or close policies for unwritable channels inside `ChannelGroup`, `Gateway`, `PacketGroup` and `PacketRooms`. See [Slow consumers](/scaling/safety#slow-consumers).

| Member                   | Signature                                                           | What it does                                              |
| ------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------- |
| `SlowConsumerGuard.from` | `static (options?: SlowConsumerOptions): SlowConsumerGuard \| null` | Builds a guard for `'drop'` or `'close'`, or `null`       |
| `dropped`                | `get number`                                                        | Total frames dropped for slow channels                    |
| `closed`                 | `get number`                                                        | Total channels closed for falling behind                  |
| `hasTracked`             | `get boolean`                                                       | True while any channel holds a non-zero drop streak       |
| `isTracked`              | `(channel: Channel): boolean`                                       | True while `channel` holds a non-zero drop streak         |
| `check`                  | `(channel: Channel, detach: (channel: Channel) => void): boolean`   | Returns whether a frame may be sent, acting on slow peers |
| `forget`                 | `(channel: Channel): void`                                          | Clears drop tracking for a channel that left              |
| `clear`                  | `(): void`                                                          | Clears all tracked drop streaks                           |

### Runtime

Selects and exposes the active `RuntimeAdapter`.

| Member            | Signature                                | What it does                               |
| ----------------- | ---------------------------------------- | ------------------------------------------ |
| `Runtime.current` | `static get RuntimeAdapter`              | Active runtime adapter                     |
| `Runtime.isBun`   | `static get boolean`                     | True while running on Bun                  |
| `Runtime.use`     | `static (adapter: RuntimeAdapter): void` | Installs a custom runtime adapter          |
| `Runtime.reset`   | `static (): void`                        | Restores the auto-detected runtime adapter |
| `Runtime.bun`     | `static (): RuntimeAdapter`              | Shared `BunRuntime` instance               |
| `Runtime.node`    | `static (): RuntimeAdapter`              | Shared `NodeRuntime` instance              |

## Protocol (`@netifyjs/protocol`)

Everything below imports from `@netifyjs/protocol`. See [Packets](/protocols/packets), [Formats](/protocols/formats) and [Guards](/protocols/guards).

| Export / Member              | Signature                                                                                 | What it does                                                                                |
| ---------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `Guards.for`                 | `Guards.for<U>(): GuardScope<U>`                                                          | Returns `guard`, `limit` and `requires` decorators bound to one user type `U`               |
| `Guards.guard`               | `Guards.guard<P, U>(check: GuardCheck<P, U>): GuardDecorator<P>`                          | One-off custom check decorator for a route method or handler class                          |
| `Guards.limit`               | `Guards.limit<P, U>(count: number, per: LimitWindow, options?: LimitOptions<P, U>)`       | One-off rate limit decorator for a route method or handler class                            |
| `Guards.requires`            | `Guards.requires(options: RequiresOptions): GuardDecorator<unknown>`                      | Turns away packets unless the handshake agreed on the given version and features            |
| `GuardScope.guard`           | `guards.guard<P>(check: GuardCheck<P, U>): GuardDecorator<P>`                             | User-scoped custom check decorator for a route method or handler class                      |
| `GuardScope.limit`           | `guards.limit<P>(count: number, per: LimitWindow, options?: LimitOptions<P, U>)`          | User-scoped rate limit decorator for a route method or handler class                        |
| `GuardScope.requires`        | `guards.requires(options: RequiresOptions): GuardDecorator<unknown>`                      | Version and feature guard decorator on a user-scoped `GuardScope`                           |
| `RedisLimitStore`            | `new RedisLimitStore(options: RedisLimitStoreOptions)`                                    | Atomic Redis GCRA `LimitStore` with local fallback on Redis errors                          |
| `Invalid`                    | `event.reason`, `event.error`, `event.raw`, `event.count`                                 | Event emitted to `@when(Invalid)` for invalid frames under `action: 'emit'`                 |
| `Packet.validate`            | `MyPacket.validate(values: unknown): string \| null`                                      | Returns the first validation failure for raw input, or `null`                               |
| `Packet.tryOf`               | `MyPacket.tryOf(values: unknown): PacketAttempt<MyPacket>`                                | Validates raw input and returns `{ ok: true, packet }` or `{ ok: false, reason }`           |
| `Field.quantized`            | `Field.quantized(options: QuantizedOptions): QuantizedField`                              | Packs a bounded float into an unsigned 1, 2 or 4 byte integer on binary wires               |
| `Field.uuid`                 | `Field.uuid(): UuidField`                                                                 | 128 bit UUID stored as 16 raw bytes on binary and MessagePack wires                         |
| `Field.flags`                | `Field.flags<T>(names: readonly T[]): FlagsField<T>`                                      | Packs 1 to 32 named booleans into a 1, 2 or 4 byte bitmask                                  |
| `Field.date`                 | `Field.date(options?: DateOptions): DateField`                                            | UTC `Date` stored as 8 byte epoch ms on binary wires and ISO 8601 on text wires             |
| `Field.set`                  | `Field.set<T>(item: FieldType<T>, options?: SetOptions): SetField<T>`                     | `ReadonlySet<T>` that rejects duplicate items on every format                               |
| `Field.discriminated`        | `Field.discriminated<V>(tag: string, variants: V): DiscriminatedField<V>`                 | Tagged union of packet classes with O(1) lookup on every format                             |
| `FieldType.optional`         | `field.optional(): OptionalField<T>`                                                      | Wraps a field so it accepts `null` and may be omitted on text wires                         |
| `FieldType.default`          | `field.default(value: T): FallbackField<T>`                                               | Wraps a field with a fallback value for omitted inputs                                      |
| `FieldType.transform`        | `field.transform<R>(options: TransformOptions<T, R>): FieldType<R>`                       | Converts wire values into another runtime representation                                    |
| `Session.attributes`         | `session.attributes: AttributeMap`                                                        | Lazy per-session `AttributeMap` shared across handlers and guards                           |
| `Session.has`                | `session.has(feature: string): boolean`                                                   | Checks whether both ends agreed on `feature` during the handshake                           |
| `Session.sendMany`           | `session.sendMany(packets: readonly object[]): void`                                      | Encodes and sends an ordered batch of packets, flushing streams once at the end             |
| `Session.ask`                | `session.ask<R>(packet: object, options?: AskOptions): Promise<R>`                        | Sends a request packet and resolves with the peer's correlated reply                        |
| `PacketGroup.sendWhere`      | `group.sendWhere(packet: object, predicate: (session: Session<U>) => boolean): void`      | Encodes a packet once and sends it to members matching `predicate`                          |
| `PacketGroup.sendEncoded`    | `group.sendEncoded(bytes: Uint8Array, except?: Session<U> \| null): number`               | Sends pre-encoded wire bytes straight to group members                                      |
| `PacketRooms`                | `PacketRooms.of<U>(options?: PacketRoomsOptions): PacketRooms<U>`                         | Named rooms with capacity caps, slow-consumer policies and optional `ShardLink` sync        |
| `PacketDispatcher.use`       | `dispatcher.use(middleware: PacketMiddleware<U>): this`                                   | Runs middleware around every matched packet route                                           |
| `Protocol.rpc`               | `protocol.rpc(options?: RpcOptions): this`                                                | Enables correlated request and reply RPC on every connection                                |
| `Protocol.describe`          | `protocol.describe(): ProtocolDescription`                                                | Structured introspection summary of the protocol and its registered packets                 |
| `Schema.describe`            | `schema.describe(): SchemaDescription`                                                    | Structured description of every field in a schema                                           |
| `Schema.toJsonSchema`        | `schema.toJsonSchema(): JsonSchemaObject`                                                 | Standard JSON Schema representation of a schema                                             |
| `ProtocolTest`               | `ProtocolTest.open<U>(options: ProtocolTestOptions<U>): ProtocolTest<U>`                  | In-memory test harness for a protocol and dispatcher over stream or WebSocket               |
| `DeltaCodec`                 | `DeltaCodec.of<P>(type: SchemaType<P>): DeltaCodec<P>`                                    | Dirty-field bitmask encoder and decoder (`encodeFull`, `encodeDiff`, `decodeFull`, `apply`) |
| `DeltaTracker`               | `DeltaTracker.of<P>(type: SchemaType<P>, initial: P): DeltaTracker<P>`                    | Tracks state across ticks (`patch`, `update`, `snapshot`, `flush`)                          |
| `SessionRegistry`            | `SessionRegistry.of<U>(options?: SessionRegistryOptions<U>): SessionRegistry<U>`          | Cluster-wide online presence, cross-shard `sendTo`, `kick` and duplicate eviction           |
| `BrowserProtocol`            | `BrowserProtocol.binary(o)`, `BrowserProtocol.json(o)`, `BrowserProtocol.msgpack(o)`      | Static builders for zero-dependency browser WebSocket protocols                             |
| `BrowserJsonProtocol`        | `BrowserJsonProtocol.of(options?: BrowserJsonOptions): BrowserJsonProtocol`               | Browser JSON wire protocol matching `JsonProtocol.websocket()`                              |
| `BrowserBinaryProtocol`      | `BrowserBinaryProtocol.of(options: BrowserBinaryOptions): BrowserBinaryProtocol`          | Browser binary wire protocol matching `BinaryProtocol.websocket()`                          |
| `BrowserMessagePackProtocol` | `BrowserMessagePackProtocol.of(options?: BrowserMessagePackOptions)`                      | Browser MessagePack wire protocol matching `MessagePackProtocol.websocket()`                |
| `ProtocolClient`             | `ProtocolClient.connect(url: string, options: ProtocolClientOptions): ProtocolClient`     | Client for TCP, TLS, WebSocket and reliable UDP, WebSocket in browsers                      |
| `ClientInbox`                | `client.inbox(options?: ClientInboxOptions): ClientInbox`                                 | Keeps packets for `next(type, options?)`                                                    |
| `ProtocolServer`             | `ProtocolServer.listen<U>(options: ProtocolServerOptions<U>): Promise<ProtocolServer<U>>` | Serves one protocol over TCP, WebSocket and reliable UDP                                    |
| `Protocol.resumable`         | `protocol.resumable(options?: ResumeOptions): this`                                       | Brings dropped players back to their session                                                |
| `Dropped`, `Returned`        | `event.at`                                                                                | Events for `@when` as a resumable player drops and comes back                               |
| `Entity`                     | `Entity.of(fields: Fields): EntityClass`                                                  | Base class for things players see                                                           |
| `Protocol.entity`            | `protocol.entity<E>(number: number, type: EntityType<E>): this`                           | Adds an entity class to a protocol                                                          |
| `SyncWorld`                  | `SyncWorld.of(protocol: Protocol, options?: SyncWorldOptions): SyncWorld`                 | Sends each player what changed near them                                                    |
| `SyncWorld.watch`            | `world.watch(session: Session, options?: WatchOptions): SyncViewer`                       | Starts showing a player the world                                                           |
| `ProtocolClient.entities`    | `client.entities: ClientEntities`                                                         | What this player can see                                                                    |
