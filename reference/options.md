---
title: Options reference
description: 'Every options type in @netifyjs/netify with its defaults, for bootstraps, channels, codecs and handlers.'
---

# Options

"Required" means there's no default. Times are in milliseconds unless a row says otherwise.

## Channels and sockets

### `ChannelOptions`

Every channel takes these, through `childOptions` on `ServerBootstrap` and `WebSocketBootstrap`, `options` on clients and `DatagramBootstrap`, and `channelOptions` on `ReliableBootstrap`. See [How it works](/guide/how-it-works).

| Option                | Type              | Default             | What it does                                                            |
| --------------------- | ----------------- | ------------------- | ----------------------------------------------------------------------- |
| `logger`              | `Logger`          | `ConsoleLogger`     | Where the channel logs                                                  |
| `highWaterMark`       | `number`          | `65536` (64 KiB)    | Queued bytes at which `isWritable` turns false                          |
| `lowWaterMark`        | `number`          | `32768` (32 KiB)    | Queued bytes it drops below to turn true again                          |
| `maxPendingBytes`     | `number`          | `4194304` (4 MiB)   | Queued bytes past which the channel fails and closes                    |
| `flushDelay`          | `number`          | `0`                 | Milliseconds flushed writes and topic publishes wait to go out together |
| `maxBacklogBytes`     | `number`          | `1048576` (1 MiB)   | Inbound bytes held while reads are paused on a socket that can't stop   |
| `closeTimeout`        | `number`          | `5000`              | Time `close` waits for queued bytes to go out before it hangs up        |
| `outbound`            | `OutboundFactory` | `StreamOutbound.of` | Builds the outbound queue, set by the bootstraps                        |
| `pauseWhenUnwritable` | `boolean`         | `false`             | Stops reading while `isWritable` is false                               |

Past `maxPendingBytes`, a `QueueFullError` goes to `exceptionCaught` and the channel closes. A `DatagramChannel` drops the packet and counts it in `droppedPackets` instead. Past `maxBacklogBytes` the channel closes too. See [Backpressure](/guide/how-it-works#backpressure).

### `SocketOptions`

TCP settings on top of `ChannelOptions`, passed to `ServerBootstrap.childOptions`. See [TCP](/transports/tcp).

| Option             | Type      | Default | What it does                                                               |
| ------------------ | --------- | ------- | -------------------------------------------------------------------------- |
| `noDelay`          | `boolean` | `true`  | Sends small writes straight away, with Nagle's algorithm off               |
| `keepAlive`        | `boolean` | `false` | Turns on TCP keep-alive probes                                             |
| `idleTimeout`      | `number`  | `0`     | Silence before the socket closes, rounded up to whole seconds, `0` for off |
| `firstReadTimeout` | `number`  | `0`     | Milliseconds a new connection gets to send its first bytes, `0` for off    |

### `ServerOptions`

The listening socket, passed to `ServerBootstrap.options`. See [TCP](/transports/tcp) and [Safety limits](/scaling/safety).

| Option                     | Type                                   | Default     | What it does                                                             |
| -------------------------- | -------------------------------------- | ----------- | ------------------------------------------------------------------------ |
| `tls`                      | `TLSOptions`                           | None        | Certificates for TLS                                                     |
| `reusePort`                | `boolean`                              | `false`     | Lets several processes share the port                                    |
| `threads`                  | `number`                               | None        | [Threads](/scaling/workers#connection-threads) that hold the connections |
| `maxConnections`           | `number`                               | No limit    | Open connections at once                                                 |
| `maxConnectionsPerAddress` | `number`                               | No limit    | Open connections from one IP                                             |
| `handshakeTimeout`         | `number`                               | `10000`     | Milliseconds a TLS handshake gets, `0` for no limit                      |
| `admit`                    | `(address: string) => boolean`         | None        | Checks an IP before a channel is allocated                               |
| `nameOf`                   | `(channel: Channel) => string \| null` | The address | What the [inspector](/production/inspector) calls a connection           |

### `DrainOptions`

Passed to `ServerChannel.drain`.

| Option    | Type          | Default | What it does                                                  |
| --------- | ------------- | ------- | ------------------------------------------------------------- |
| `timeout` | `number`      | `5000`  | Milliseconds to wait for open connections before closing them |
| `signal`  | `AbortSignal` | None    | Cancels the wait early and closes remaining connections       |

### `ShutdownOptions`

Passed to `Shutdown.watch`. See [Shut down cleanly](/recipes/shutdown).

| Option    | Type                        | Default                 | What it does                                                     |
| --------- | --------------------------- | ----------------------- | ---------------------------------------------------------------- |
| `timeout` | `number`                    | `5000`                  | Milliseconds budgeted across all draining targets                |
| `signals` | `readonly NodeJS.Signals[]` | `['SIGINT', 'SIGTERM']` | Process signals that trigger shutdown                            |
| `onError` | `(error: unknown) => void`  | None                    | Receives errors thrown while draining or closing a target        |
| `exit`    | `boolean`                   | `false`                 | Calls `process.exit` once every target finishes, `1` on an error |

### `ClientOptions`

On top of `SocketOptions`, passed to `Bootstrap.options`.

| Option           | Type                    | Default | What it does                                                    |
| ---------------- | ----------------------- | ------- | --------------------------------------------------------------- |
| `tls`            | `TLSOptions \| boolean` | None    | `true` for Bun's defaults, or your own settings                 |
| `connectTimeout` | `number`                | `0`     | Milliseconds to wait for the connection to open, `0` for no cap |

### `BindOptions`

Passed to `ServerBootstrap.bind`. Give a host and port or a Unix socket path.

| Option     | Type     | Default     | What it does                           |
| ---------- | -------- | ----------- | -------------------------------------- |
| `hostname` | `string` | `'0.0.0.0'` | Interface to bind                      |
| `port`     | `number` | Required    | Port, `0` for any free port            |
| `unix`     | `string` | Required    | Socket path, in place of the two above |

### `ConnectOptions`

Passed to `Bootstrap.connect`. Give a host and port or a Unix socket path.

| Option     | Type     | Default  | What it does                           |
| ---------- | -------- | -------- | -------------------------------------- |
| `hostname` | `string` | Required | Server host name or IP                 |
| `port`     | `number` | Required | Server port                            |
| `unix`     | `string` | Required | Socket path, in place of the two above |

### `ConnectCallOptions`

Optional second argument to `Bootstrap.connect`.

| Option   | Type           | Default | What it does                             |
| -------- | -------------- | ------- | ---------------------------------------- |
| `signal` | `AbortSignal`  | None    | Cancels the pending connect if aborted   |
| `before` | `ChannelSetup` | None    | Runs on the channel ahead of the handler |

### `ReconnectOptions`

Retry timing for `ReconnectingClient`. Out of range values throw a `RangeError`.

| Option         | Type     | Default  | What it does                         |
| -------------- | -------- | -------- | ------------------------------------ |
| `initialDelay` | `number` | `100`    | Wait before the first retry          |
| `maxDelay`     | `number` | `30000`  | Longest wait                         |
| `factor`       | `number` | `2`      | Multiplier per attempt, at least `1` |
| `jitter`       | `number` | `0.2`    | Random spread, `0` to `1`            |
| `maxAttempts`  | `number` | No limit | Failures in a row before giving up   |

## Datagrams

See [UDP](/transports/udp).

### `DatagramBindOptions`

Passed to `DatagramBootstrap.bind` and `ReliableBootstrap.bind`.

| Option              | Type     | Default      | What it does                                                         |
| ------------------- | -------- | ------------ | -------------------------------------------------------------------- |
| `hostname`          | `string` | `'0.0.0.0'`  | Interface to bind                                                    |
| `port`              | `number` | `0`          | Port, `0` for any free port                                          |
| `receiveBufferSize` | `number` | The system's | Bytes of datagrams the kernel holds for the socket                   |
| `sendBufferSize`    | `number` | The system's | Bytes the kernel holds on the way out                                |
| `threads`           | `number` | None         | [Threads](/scaling/workers#connection-threads) that hold the sockets |

Linux caps them at `net.core.rmem_max` and `net.core.wmem_max`. Getting less logs `Socket buffer is smaller than asked` with both sizes.

### `DatagramConnectOptions`

Passed to `DatagramBootstrap.connect`, on top of `DatagramBindOptions`.

| Option           | Type     | Default  | What it does         |
| ---------------- | -------- | -------- | -------------------- |
| `remoteHostname` | `string` | Required | Peer host name or IP |
| `remotePort`     | `number` | Required | Peer port            |

Without `hostname`, it binds `0.0.0.0`, or `::` for an IPv6 peer.

## Codecs

See [Codecs](/guide/codecs). Out of range values throw a `RangeError` on construction.

### `DecoderOptions`

For `ByteToMessageDecoder` and every built-in framing decoder.

| Option          | Type      | Default             | What it does                                                         |
| --------------- | --------- | ------------------- | -------------------------------------------------------------------- |
| `maxCumulation` | `number`  | `16777216` (16 MiB) | Most bytes held while waiting for a whole frame                      |
| `pooled`        | `boolean` | `true`              | Hands frames out from a pool and takes them back after `channelRead` |

### `LengthFieldOptions`

For `LengthFieldBasedFrameDecoder`, on top of `DecoderOptions`.

| Option                | Type                | Default  | What it does                                      |
| --------------------- | ------------------- | -------- | ------------------------------------------------- |
| `maxFrameLength`      | `number`            | Required | Largest frame                                     |
| `lengthFieldOffset`   | `number`            | `0`      | Where the length field starts                     |
| `lengthFieldLength`   | `LengthFieldLength` | Required | Length field size, `1`, `2`, `3`, `4` or `8`      |
| `lengthAdjustment`    | `number`            | `0`      | Added to the length field's value                 |
| `initialBytesToStrip` | `number`            | `0`      | Bytes cut off the front of a frame                |
| `endian`              | `Endian`            | `'big'`  | Byte order of the length field                    |
| `joinFrames`          | `boolean`           | `false`  | Hands on the whole frames in a read as one buffer |

### `PrependerOptions`

For `LengthFieldPrepender`.

| Option                            | Type                | Default  | What it does                   |
| --------------------------------- | ------------------- | -------- | ------------------------------ |
| `lengthFieldLength`               | `LengthFieldLength` | Required | Length field size              |
| `lengthAdjustment`                | `number`            | `0`      | Added to the body length       |
| `lengthIncludesLengthFieldLength` | `boolean`           | `false`  | Counts the field's own bytes   |
| `endian`                          | `Endian`            | `'big'`  | Byte order of the length field |

### `LineOptions`

For `LineBasedFrameDecoder`.

| Option           | Type      | Default  | What it does              |
| ---------------- | --------- | -------- | ------------------------- |
| `maxLength`      | `number`  | Required | Longest line              |
| `stripDelimiter` | `boolean` | `true`   | Leaves the LF or CRLF off |

### `DelimiterOptions`

For `DelimiterBasedFrameDecoder`. `DelimiterBasedFrameDecoder.nulDelimiter` and `DelimiterBasedFrameDecoder.lineDelimiter` are ready-made lists.

| Option           | Type                    | Default  | What it does                    |
| ---------------- | ----------------------- | -------- | ------------------------------- |
| `maxFrameLength` | `number`                | Required | Longest frame                   |
| `delimiters`     | `readonly Uint8Array[]` | Required | Byte sequences that end a frame |
| `stripDelimiter` | `boolean`               | `true`   | Leaves the delimiter off        |

### Fixed length

`new FixedLengthFrameDecoder(frameLength)`.

| Option        | Type     | Default  | What it does        |
| ------------- | -------- | -------- | ------------------- |
| `frameLength` | `number` | Required | Size of every frame |

### String

`new StringDecoder(encoding)`. `StringEncoder` takes nothing and writes UTF-8.

| Option     | Type       | Default   | What it does                  |
| ---------- | ---------- | --------- | ----------------------------- |
| `encoding` | `Encoding` | `'utf-8'` | Any label `TextDecoder` knows |

### `BinaryCodecOptions`

For `BinaryCodec<T>`.

| Option    | Type                                 | Default  | What it does                   |
| --------- | ------------------------------------ | -------- | ------------------------------ |
| `encode`  | `(message: T) => Uint8Array`         | Required | Turns a message into bytes     |
| `decode`  | `(bytes: Uint8Array) => T`           | Required | Turns one frame into a message |
| `accepts` | `(message: unknown) => message is T` | Required | Picks the messages to encode   |

### Protobuf

`new ProtobufCodec<T>(type, accepts)`.

| Option    | Type                                 | Default  | What it does                 |
| --------- | ------------------------------------ | -------- | ---------------------------- |
| `type`    | `ProtobufType`                       | Required | A protobufjs message type    |
| `accepts` | `(message: unknown) => message is T` | Required | Picks the messages to encode |

### MessagePack

`new MessagePackCodec<T>(packer, accepts)`.

| Option    | Type                                 | Default  | What it does                    |
| --------- | ------------------------------------ | -------- | ------------------------------- |
| `packer`  | `MessagePacker`                      | Required | Object with `pack` and `unpack` |
| `accepts` | `(message: unknown) => message is T` | Required | Picks the messages to encode    |

### `ProxyProtocolOptions`

For `ProxyProtocolHandler`. Decodes HAProxy PROXY v1 and v2 headers from trusted peers. See [Safety limits](/scaling/safety#behind-a-proxy).

| Option            | Type                | Default  | What it does                                                         |
| ----------------- | ------------------- | -------- | -------------------------------------------------------------------- |
| `trustedProxies`  | `readonly string[]` | Required | IPv4 or IPv6 addresses and CIDR ranges allowed to send PROXY headers |
| `optional`        | `boolean`           | `false`  | Passes non-PROXY traffic through without failing                     |
| `maxHeaderLength` | `number`            | `536`    | Cap on header bytes including TLVs, at least `16`                    |
| `headerTimeout`   | `number`            | `5000`   | Milliseconds the PROXY header gets to arrive, `0` for off            |

### `CompressionOptions`

For `CompressionCodec`. Compresses and decompresses framed `ByteBuf` messages with a 1-byte header flag. See [Safety limits](/scaling/safety#frame-compression).

| Option                 | Type                   | Default             | What it does                                                   |
| ---------------------- | ---------------------- | ------------------- | -------------------------------------------------------------- |
| `algorithm`            | `CompressionAlgorithm` | `'zstd'`            | `'zstd'` or `'gzip'`                                           |
| `minBytes`             | `number`               | `256`               | Payloads smaller than this go raw                              |
| `maxDecompressedBytes` | `number`               | `16777216` (16 MiB) | Cap on decompressed frame size                                 |
| `maxCompressionRatio`  | `number`               | `100`               | Maximum allowed expansion ratio over compressed bytes          |
| `level`                | `number`               | Algorithm default   | Effort level, `1` to `22` for `zstd` or `-1` to `9` for `gzip` |

### `HttpDecoderOptions`

For `HttpRequestDecoder`, `HttpResponseDecoder`, `HttpServerCodec` and `HttpClientCodec`. See [HTTP](/transports/http#limits).

| Option                 | Type     | Default                              | What it does                                                       |
| ---------------------- | -------- | ------------------------------------ | ------------------------------------------------------------------ |
| `maxInitialLineLength` | `number` | `4096`                               | Longest first line in bytes                                        |
| `maxHeaderSize`        | `number` | `8192`                               | Largest header block in bytes                                      |
| `maxChunkSize`         | `number` | `8192`                               | Largest piece of a chunk                                           |
| `headerTimeout`        | `number` | `0`, or `10000` on `HttpServerCodec` | Milliseconds the first line and headers get to arrive, `0` for off |
| `minBodyRate`          | `number` | `240`                                | Bytes a second a body has to keep up over each `headerTimeout`     |
| `maxHeaderCount`       | `number` | `100`                                | Maximum header lines per message                                   |
| `maxTrailerCount`      | `number` | `32`                                 | Maximum trailer lines per chunked message                          |

### `HttpServerCodecOptions`

For `HttpServerCodec`, on top of `HttpDecoderOptions`.

| Option                     | Type      | Default | What it does                                                           |
| -------------------------- | --------- | ------- | ---------------------------------------------------------------------- |
| `answerBadRequests`        | `boolean` | `true`  | Answers refused requests before closing                                |
| `keepAliveTimeout`         | `number`  | `0`     | Milliseconds an idle keep-alive connection stays open, `0` for off     |
| `maxRequestsPerConnection` | `number`  | `0`     | Completed responses on one connection before closing, `0` for no limit |

### `HttpCompressionOptions`

For `HttpCompressionHandler`. Negotiates `Accept-Encoding` and compresses outbound `FullHttpResponse` bodies. See [HTTP](/transports/http#compression).

| Option       | Type                                                            | Default            | What it does                                           |
| ------------ | --------------------------------------------------------------- | ------------------ | ------------------------------------------------------ |
| `algorithms` | `readonly CompressionAlgorithm[]`                               | `['zstd', 'gzip']` | Algorithms in server preference order                  |
| `minBytes`   | `number`                                                        | `512`              | Responses smaller than this stay raw                   |
| `level`      | `number`                                                        | Algorithm default  | Compression effort level                               |
| `filter`     | `(request: HttpRequest, response: FullHttpResponse) => boolean` | Compresses all     | Decides whether an individual response gets compressed |
| `maxPending` | `number`                                                        | `1024`             | Maximum pipelined requests tracked at once             |

### HTTP aggregator

`new HttpObjectAggregator(maxContentLength)`.

| Option             | Type     | Default  | What it does          |
| ------------------ | -------- | -------- | --------------------- |
| `maxContentLength` | `number` | Required | Largest body in bytes |

### `WebSocketDecoderOptions`

For `WebSocketFrameDecoder`. See [WebSocket](/transports/websocket#the-websocket-codec).

| Option                    | Type      | Default                     | What it does                                      |
| ------------------------- | --------- | --------------------------- | ------------------------------------------------- |
| `expectMaskedFrames`      | `boolean` | Required                    | Expects masked frames, `true` on servers          |
| `maxFramePayloadLength`   | `number`  | `65536` (64 KiB)            | Largest payload, at least `125`                   |
| `maxMessagePayloadLength` | `number`  | `16x maxFramePayloadLength` | Cumulative bytes across fragmented messages       |
| `inPlace`                 | `boolean` | `true`                      | Decodes frames in the read buffer without copying |

### `WebSocketEncoderOptions`

For `WebSocketFrameEncoder`.

| Option        | Type      | Default  | What it does                             |
| ------------- | --------- | -------- | ---------------------------------------- |
| `maskPayload` | `boolean` | Required | Masks outgoing frames, `true` on clients |

### `WebSocketServerOptions`

For `WebSocketServerProtocolHandler`. A plain string is the `path`.

| Option                    | Type                                                 | Default                     | What it does                                      |
| ------------------------- | ---------------------------------------------------- | --------------------------- | ------------------------------------------------- |
| `path`                    | `string`                                             | Required                    | Path to upgrade on                                |
| `subprotocols`            | `readonly string[]`                                  | `[]`                        | Subprotocols it agrees to                         |
| `maxFramePayloadLength`   | `number`                                             | `65536` (64 KiB)            | Largest inbound payload                           |
| `maxMessagePayloadLength` | `number`                                             | `16x maxFramePayloadLength` | Cumulative bytes across fragmented messages       |
| `allowedOrigins`          | `readonly string[] \| ((origin: string) => boolean)` | Any origin                  | Allowed `Origin` header values or predicate       |
| `autoPong`                | `boolean`                                            | `true`                      | Replies to `Ping` frames with `Pong`              |
| `inPlace`                 | `boolean`                                            | `true`                      | Decodes frames in the read buffer without copying |

### `WebSocketClientOptions`

For `WebSocketClientProtocolHandler`. A plain string is the `uri`.

| Option                    | Type                | Default                     | What it does                                      |
| ------------------------- | ------------------- | --------------------------- | ------------------------------------------------- |
| `uri`                     | `string`            | Required                    | Server URL, `ws`, `wss`, `http` or `https`        |
| `subprotocols`            | `readonly string[]` | `[]`                        | Subprotocols to ask for, in order                 |
| `headers`                 | `HttpHeaders`       | Empty                       | Extra headers on the upgrade request              |
| `maxFramePayloadLength`   | `number`            | `65536` (64 KiB)            | Largest inbound payload                           |
| `maxMessagePayloadLength` | `number`            | `16x maxFramePayloadLength` | Cumulative bytes across fragmented messages       |
| `autoPong`                | `boolean`           | `true`                      | Replies to `Ping` frames with `Pong`              |
| `inPlace`                 | `boolean`           | `true`                      | Decodes frames in the read buffer without copying |

## Handlers

See [Handlers](/guide/handlers) and [Safety limits](/scaling/safety).

### `IdleOptions`

For `IdleStateHandler`. A negative value throws a `RangeError`.

| Option       | Type     | Default | What it does                                     |
| ------------ | -------- | ------- | ------------------------------------------------ |
| `readerIdle` | `number` | `0`     | Quiet reads before an event, `0` for off         |
| `writerIdle` | `number` | `0`     | Quiet writes before an event, `0` for off        |
| `allIdle`    | `number` | `0`     | Quiet on both sides before an event, `0` for off |

### Timeouts

`new ReadTimeoutHandler(timeout)` and `new WriteTimeoutHandler(timeout)`. A value that isn't positive and finite, or is above 2147483647 ms, throws a `RangeError`. `IdleStateHandler` has the same upper limit.

| Option    | Type     | Default  | What it does                                                                 |
| --------- | -------- | -------- | ---------------------------------------------------------------------------- |
| `timeout` | `number` | Required | Quiet reads, or time for a flushed batch to reach the socket, before closing |

### `TrafficShapingOptions`

For `ChannelTrafficShapingHandler` and `GlobalTrafficShapingHandler`. See [Rate limits](/scaling/safety#rate-limits).

| Option       | Type     | Default | What it does                                |
| ------------ | -------- | ------- | ------------------------------------------- |
| `readLimit`  | `number` | `0`     | Bytes read a second, `0` for no limit       |
| `writeLimit` | `number` | `0`     | Bytes written a second, `0` for no limit    |
| `maxDelay`   | `number` | `15000` | Longest a single read or write waits, in ms |

### `MetricsOptions`

For `MetricsHandler`. See [Metrics](/scaling/metrics).

| Option   | Type      | Default | What it does                                                                                                                |
| -------- | --------- | ------- | --------------------------------------------------------------------------------------------------------------------------- |
| `timing` | `boolean` | `false` | Measures time in later handlers, populating `averageTime`, `slowestTime`, `latencyP50Ms`, `latencyP95Ms` and `latencyP99Ms` |

### `PrometheusOptions`

Passed to `MetricsHandler.prometheus`.

| Option   | Type                               | Default    | What it does                                |
| -------- | ---------------------------------- | ---------- | ------------------------------------------- |
| `prefix` | `string`                           | `'netify'` | Metric name prefix                          |
| `labels` | `Readonly<Record<string, string>>` | None       | Static labels attached to every metric line |

### Logging

`new LoggingHandler(logger)`.

| Option   | Type             | Default             | What it does  |
| -------- | ---------------- | ------------------- | ------------- |
| `logger` | `Logger \| null` | The pipeline logger | Where it logs |

### `ConsoleLoggerOptions`

`new ConsoleLogger(options)`.

| Option  | Type       | Default  | What it does                                                       |
| ------- | ---------- | -------- | ------------------------------------------------------------------ |
| `level` | `LogLevel` | `'info'` | Quietest line printed, `'debug'`, `'info'`, `'warn'` or `'silent'` |

### `OffloadOptions`

For `OffloadHandler<I, O>`. See [Worker threads](/scaling/workers#offloadhandler).

| Option        | Type                                 | Default  | What it does                           |
| ------------- | ------------------------------------ | -------- | -------------------------------------- |
| `pool`        | `WorkerPool<I, O>`                   | Required | Threads that do the work               |
| `accepts`     | `(message: unknown) => message is I` | Required | Picks the messages to offload          |
| `maxInFlight` | `number`                             | `16`     | Jobs per connection before reads pause |
| `transfer`    | `(message: I) => Transferable[]`     | None     | Buffers to move to the thread uncopied |

## Workers and processes

### `WorkerPoolOptions`

For `WorkerPool`. See [Worker threads](/scaling/workers#workerpool).

| Option       | Type            | Default      | What it does                                                |
| ------------ | --------------- | ------------ | ----------------------------------------------------------- |
| `script`     | `string \| URL` | Required     | Script that starts a `WorkerService`                        |
| `workers`    | `number`        | One per core | Threads to start                                            |
| `maxQueued`  | `number`        | `1024`       | Jobs the pool holds, running or not                         |
| `jobTimeout` | `number`        | Off          | Time a thread gets for each job before it's replaced, in ms |

### `WorkerGroupOptions`

For `WorkerGroup`. See [Worker threads](/scaling/workers#workergroup).

| Option        | Type                               | Default         | What it does                                 |
| ------------- | ---------------------------------- | --------------- | -------------------------------------------- |
| `script`      | `string \| URL`                    | Required        | Script each thread runs                      |
| `workers`     | `number`                           | One per core    | Threads to start                             |
| `shared`      | `SharedArrayBuffer`                | None            | Memory every thread can see                  |
| `env`         | `Readonly<Record<string, string>>` | None            | Extra environment variables                  |
| `argv`        | `readonly string[]`                | `[]`            | Extra arguments at the end of `process.argv` |
| `restart`     | `boolean`                          | `true`          | Start dead threads again                     |
| `stopTimeout` | `number`                           | `10000`         | Time a stopping thread gets, in ms           |
| `logger`      | `Logger`                           | `ConsoleLogger` | Where dead threads get reported              |

### `SharedRingOptions`

Passed to `SharedRingBuffer.create`. See [Worker threads](/scaling/workers#shared-memory-ring-buffer).

| Option     | Type     | Default          | What it does                                                         |
| ---------- | -------- | ---------------- | -------------------------------------------------------------------- |
| `capacity` | `number` | `65536` (64 KiB) | Data region size in bytes, rounded up to a power of two, 64 to 1 GiB |

### `ClusterOptions`

For `Cluster`. See [Clustering](/scaling/clustering).

| Option         | Type                               | Default      | What it does                                          |
| -------------- | ---------------------------------- | ------------ | ----------------------------------------------------- |
| `script`       | `string`                           | Required     | Entry file, run with `bun`                            |
| `workers`      | `number`                           | One per core | Processes to start                                    |
| `restart`      | `boolean`                          | `true`       | Restarts workers that exit                            |
| `argv`         | `readonly string[]`                | `[]`         | Arguments after the script path                       |
| `env`          | `Readonly<Record<string, string>>` | None         | Merged over the parent's environment                  |
| `stopTimeout`  | `number`                           | `10000`      | Time a stopping worker gets before it's killed, in ms |
| `readyTimeout` | `number`                           | `10000`      | Time `reload` waits for `Cluster.ready()`, in ms      |

Each worker gets `NETIFY_WORKER`, `NETIFY_WORKERS` and `NETIFY_CLUSTER`, read back with `Cluster.workerId`, `Cluster.workerCount` and `Cluster.clusterId`. Set [`NETIFY_PRELOAD`](/scaling/clustering#load-a-module-into-every-worker) to load a module into each one first.

### `ShardLinkOptions`

Passed to `ShardLink.open`. See [Sharding](/scaling/sharding).

| Option           | Type                   | Default                      | What it does                                        |
| ---------------- | ---------------------- | ---------------------------- | --------------------------------------------------- |
| `id`             | `number`               | `Cluster.workerId`, or `0`   | Id of this shard                                    |
| `peers`          | `readonly ShardPeer[]` | Unix sockets for the cluster | Every shard's address, by id                        |
| `timeout`        | `number`               | `5000`                       | Time a request waits for its reply, in ms           |
| `handoffTimeout` | `number`               | `30000`                      | Time a handed off player waits to be claimed, in ms |
| `maxMessageSize` | `number`               | `16777216`                   | Largest frame of batched messages, in bytes         |
| `maxBacklog`     | `number`               | `16777216`                   | Unsent bytes a shard can have waiting               |
| `secret`         | `string \| Uint8Array` | The cluster's, or none       | Shared secret other shards must prove they hold     |
| `insecure`       | `boolean`              | `false`                      | Lets links to other machines run without a secret   |
| `logger`         | `Logger`               | `ConsoleLogger`              | Where listener failures go                          |

## Reliable UDP

See [Reliable UDP](/transports/reliable#options). Out of range values throw a `RangeError` when the handler is created.

### `ReliableOptions`

For `ReliableHandler`.

| Option                   | Type                                     | Default                        | What it does                                                             |
| ------------------------ | ---------------------------------------- | ------------------------------ | ------------------------------------------------------------------------ |
| `role`                   | `ReliableRole`                           | Required                       | `'server'` or `'client'`                                                 |
| `server`                 | `PacketAddress`                          | Required on clients            | Address of the server to connect to                                      |
| `lanes`                  | `readonly LaneOptions[]`                 | `ReliableHandler.defaultLanes` | Lanes, the same on both ends, `1` to `127`                               |
| `mtu`                    | `number`                                 | `1200`                         | Largest packet, `256` to `65507`                                         |
| `timeout`                | `number`                                 | `10000`                        | Silence before a peer is dropped                                         |
| `keepalive`              | `number`                                 | `1000`                         | Time without sending before an empty packet goes out                     |
| `tick`                   | `number`                                 | `10`                           | How often resends and timeouts are checked                               |
| `ackDelay`               | `number`                                 | `1`                            | Longest a lone ack waits                                                 |
| `maxPeers`               | `number`                                 | `4096`                         | Peers at once                                                            |
| `maxPeersPerAddress`     | `number`                                 | `64`                           | Peers from one IP, or one `/64` for IPv6                                 |
| `maxMessageSize`         | `number`                                 | `262144` (256 KiB)             | Largest message after joining fragments                                  |
| `maxQueuedBytes`         | `number`                                 | `4194304` (4 MiB)              | Bytes queued per lane before `send` throws, plus 64 per message          |
| `maxResends`             | `number`                                 | `64`                           | Sends of one message before the peer is dropped                          |
| `window`                 | `number`                                 | `1024`                         | Reliable messages in flight per lane, `1` to `16384`                     |
| `congestion`             | `boolean`                                | `false`                        | Starts with a small window and halves it on loss                         |
| `maxSendRate`            | `number`                                 | `0`                            | Bytes a second per peer, `0` for no limit                                |
| `pacing`                 | `boolean`                                | `true`                         | Grows the data in flight as acks arrive                                  |
| `encryption`             | `boolean \| EncryptionOptions`           | `false`                        | Encrypts data packets on both ends                                       |
| `simulate`               | `SimulateOptions`                        | Off                            | Fakes loss and lag                                                       |
| `admit`                  | `(address: string) => boolean`           | None                           | Checks new remote addresses before issuing cookies                       |
| `maxPacketsPerSecond`    | `number`                                 | `0`                            | Inbound data packets per second per peer, `0` for unlimited              |
| `maxAuthFailures`        | `number`                                 | `0`                            | Forged packets before a peer is dropped, `0` for no limit                |
| `maxChallengesPerSecond` | `number`                                 | `0`                            | Outbound stateless challenges per second across peers, `0` for unlimited |
| `nameOf`                 | `(peer: ReliablePeer) => string \| null` | The address                    | What the [inspector](/production/inspector) calls a connection           |

`ReliableHandler.defaultLanes` is `reliable-ordered` on lane 0 and `unreliable` on lane 1.

### `ReliableSettings`

Passed to `ReliableBootstrap.options`. It's `ReliableOptions` without `role` and `server`, which come from `bind` or `connect`. Every field is optional.

### `LaneOptions`

| Option           | Type       | Default         | What it does                                                                             |
| ---------------- | ---------- | --------------- | ---------------------------------------------------------------------------------------- |
| `delivery`       | `Delivery` | Required        | `'reliable-ordered'`, `'reliable-unordered'`, `'unreliable-sequenced'` or `'unreliable'` |
| `maxQueuedBytes` | `number`   | Handler setting | Queue cap override in bytes for this lane                                                |
| `maxResends`     | `number`   | Handler setting | Resend cap override for this lane                                                        |
| `priority`       | `number`   | `0`             | Outgoing packing priority, higher values pack first                                      |

### `EncryptionOptions`

`encryption: true` is the same as `{}`.

| Option            | Type         | Default      | What it does                            |
| ----------------- | ------------ | ------------ | --------------------------------------- |
| `keyPair`         | `KeyPair`    | A fresh pair | Own X25519 keys                         |
| `serverPublicKey` | `Uint8Array` | None         | Key a client expects the server to have |

### `SimulateOptions`

Fields you leave out are `0`.

| Option      | Type     | Default | What it does                            |
| ----------- | -------- | ------- | --------------------------------------- |
| `loss`      | `number` | `0`     | Share of packets dropped, `0` to `1`    |
| `latency`   | `number` | `0`     | Delay added to every packet             |
| `jitter`    | `number` | `0`     | Extra random delay up to this           |
| `duplicate` | `number` | `0`     | Share of packets sent twice, `0` to `1` |

## WebSocket server

See [WebSocket](/transports/websocket).

### `WebSocketBootstrapOptions`

Passed to `WebSocketBootstrap.options`.

| Option                     | Type                                            | Default             | What it does                                                                |
| -------------------------- | ----------------------------------------------- | ------------------- | --------------------------------------------------------------------------- |
| `path`                     | `string`                                        | Any path            | Only upgrades requests for this path                                        |
| `tls`                      | `TLSOptions`                                    | None                | Certificates for `wss`                                                      |
| `reusePort`                | `boolean`                                       | `false`             | Lets several processes share the port                                       |
| `threads`                  | `number`                                        | None                | [Threads](/scaling/workers#connection-threads) that hold the connections    |
| `maxConnections`           | `number`                                        | No limit            | Open connections, extras get a `503`                                        |
| `maxConnectionsPerAddress` | `number`                                        | No limit            | Open connections from one IP, extras get a `429`                            |
| `maxPayloadLength`         | `number`                                        | `1048576` (1 MiB)   | Largest message a client can send                                           |
| `idleTimeout`              | `number`                                        | `120`               | Seconds of silence before Bun closes the socket                             |
| `backpressureLimit`        | `number`                                        | `16777216` (16 MiB) | Bytes Bun queues before Netify holds sends                                  |
| `parkLimit`                | `number`                                        | `1048576` (1 MiB)   | Bytes Bun holds for a socket before Netify queues its topic messages itself |
| `closeOnBackpressureLimit` | `boolean`                                       | `false`             | Closes a socket past the limit                                              |
| `perMessageDeflate`        | `boolean`                                       | `false`             | Compresses messages, Bun only                                               |
| `sendPings`                | `boolean`                                       | `true`              | Pings idle sockets                                                          |
| `upgrade`                  | `UpgradeHandler`                                | Accepts everyone    | Checks each request before upgrading                                        |
| `controlFrames`            | `boolean`                                       | `false`             | Passes pings and pongs to the pipeline                                      |
| `pooled`                   | `boolean`                                       | `true`              | Reuses each channel's binary frame                                          |
| `nameOf`                   | `(channel: WebSocketChannel) => string \| null` | The address         | What the [inspector](/production/inspector) calls a connection              |

A closing socket gets `closeTimeout` from `ChannelOptions`, set through `childOptions`.

### `WebSocketBindOptions`

Passed to `WebSocketBootstrap.bind`.

| Option     | Type     | Default     | What it does                |
| ---------- | -------- | ----------- | --------------------------- |
| `hostname` | `string` | `'0.0.0.0'` | Interface to bind           |
| `port`     | `number` | Required    | Port, `0` for any free port |

### `UpgradeVerdict`

What the `upgrade` hook returns.

| Option    | Type          | Default  | What it does                                   |
| --------- | ------------- | -------- | ---------------------------------------------- |
| `accept`  | `boolean`     | Required | Lets the client in or turns it away            |
| `data`    | `unknown`     | `null`   | Kept as `WebSocketChannel.data`, when accepted |
| `headers` | `HeadersInit` | None     | Extra headers on the `101`, when accepted      |
| `status`  | `number`      | `403`    | Status to answer with, when refused            |

## Buffers

See [ByteBuf](/guide/bytebuf) and [Game servers](/scaling/games#packing-state).

### `QuantizerOptions`

For `Quantizer`. Out of range values throw a `RangeError`.

| Option | Type     | Default  | What it does                           |
| ------ | -------- | -------- | -------------------------------------- |
| `min`  | `number` | Required | Smallest value, lower ones are clamped |
| `max`  | `number` | Required | Largest value, higher ones are clamped |
| `bits` | `number` | Required | Bit width, `1` to `32`                 |

### `ByteBuf.allocate`

| Option        | Type     | Default             | What it does        |
| ------------- | -------- | ------------------- | ------------------- |
| `capacity`    | `number` | `256`               | Starting size       |
| `maxCapacity` | `number` | `67108864` (64 MiB) | Size it can grow to |

### `RingQueueOptions`

For `RingQueue`.

| Option            | Type     | Default | What it does                                      |
| ----------------- | -------- | ------- | ------------------------------------------------- |
| `initialCapacity` | `number` | `16`    | Starting slot count, rounded up to a power of two |
