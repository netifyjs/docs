---
title: Options reference
description: 'Every options type in @netifyjs/netify with its defaults, for bootstraps, channels, codecs and handlers.'
---

# Options

"Default" is what you get when you leave a setting out, and "Required" means there's no default and you have to set it. Times are in milliseconds unless a row says otherwise.

## Channels and sockets

### `ChannelOptions`

Every kind of channel takes these. You pass them through `childOptions` on `ServerBootstrap` and `WebSocketBootstrap`, `options` on clients and `DatagramBootstrap`, and `channelOptions` on `ReliableBootstrap`. [How it works](/guide/how-it-works) explains what they control.

| Option            | Type              | Default             | What it does                                                          |
| ----------------- | ----------------- | ------------------- | --------------------------------------------------------------------- |
| `logger`          | `Logger`          | `ConsoleLogger`     | Where the channel logs                                                |
| `highWaterMark`   | `number`          | `65536` (64 KiB)    | Queued bytes at which `isWritable` turns false                        |
| `lowWaterMark`    | `number`          | `32768` (32 KiB)    | Queued bytes it drops below to turn true again                        |
| `maxPendingBytes` | `number`          | `4194304` (4 MiB)   | Queued bytes past which the channel fails and closes                  |
| `flushDelay`      | `number`          | `0`                 | Milliseconds flushed writes wait to go out together                   |
| `maxBacklogBytes` | `number`          | `1048576` (1 MiB)   | Inbound bytes held while reads are paused on a socket that can't stop |
| `closeTimeout`    | `number`          | `5000`              | Time `close` waits for queued bytes to go out before it hangs up      |
| `outbound`        | `OutboundFactory` | `StreamOutbound.of` | Builds the queue outgoing bytes wait in, set by the bootstraps        |

Going past `maxPendingBytes` raises a `QueueFullError` in `exceptionCaught` and closes the channel, except on a `DatagramChannel`, which drops the packet and counts it in `droppedPackets`. Going past `maxBacklogBytes` closes the channel too. [Backpressure](/guide/how-it-works#backpressure) has more on both.

### `SocketOptions`

TCP settings for each connection, on top of every `ChannelOptions` field. Pass them to `ServerBootstrap.childOptions`. [TCP](/transports/tcp) shows them in use.

| Option        | Type      | Default | What it does                                                               |
| ------------- | --------- | ------- | -------------------------------------------------------------------------- |
| `noDelay`     | `boolean` | `true`  | Sends small writes straight away, with Nagle's algorithm off               |
| `keepAlive`   | `boolean` | `false` | Turns on TCP keep-alive probes                                             |
| `idleTimeout` | `number`  | `0`     | Silence before the socket closes, rounded up to whole seconds, `0` for off |

### `ServerOptions`

Settings for the listening socket, passed to `ServerBootstrap.options`. [TCP](/transports/tcp) and [Safety limits](/scaling/safety) explain when to set them.

| Option                     | Type         | Default  | What it does                          |
| -------------------------- | ------------ | -------- | ------------------------------------- |
| `tls`                      | `TLSOptions` | None     | Certificates for TLS                  |
| `reusePort`                | `boolean`    | `false`  | Lets several processes share the port |
| `maxConnections`           | `number`     | No limit | Open connections at once              |
| `maxConnectionsPerAddress` | `number`     | No limit | Open connections from one IP          |

### `ClientOptions`

Settings for a client socket, on top of every `SocketOptions` field. Pass them to `Bootstrap.options`.

| Option | Type                    | Default | What it does                                    |
| ------ | ----------------------- | ------- | ----------------------------------------------- |
| `tls`  | `TLSOptions \| boolean` | None    | `true` for Bun's defaults, or your own settings |

### `BindOptions`

Where a server listens, passed to `ServerBootstrap.bind`. Give either a host and port or a Unix socket path.

| Option     | Type     | Default     | What it does                           |
| ---------- | -------- | ----------- | -------------------------------------- |
| `hostname` | `string` | `'0.0.0.0'` | Interface to bind                      |
| `port`     | `number` | Required    | Port, `0` for any free port            |
| `unix`     | `string` | Required    | Socket path, in place of the two above |

### `ConnectOptions`

Where a client connects, passed to `Bootstrap.connect`. Give either a host and port or a Unix socket path.

| Option     | Type     | Default  | What it does                           |
| ---------- | -------- | -------- | -------------------------------------- |
| `hostname` | `string` | Required | Server host name or IP                 |
| `port`     | `number` | Required | Server port                            |
| `unix`     | `string` | Required | Socket path, in place of the two above |

### `ReconnectOptions`

How long `ReconnectingClient` waits between attempts. A value out of range throws a `RangeError`.

| Option         | Type     | Default  | What it does                         |
| -------------- | -------- | -------- | ------------------------------------ |
| `initialDelay` | `number` | `100`    | Wait before the first retry          |
| `maxDelay`     | `number` | `30000`  | Longest wait                         |
| `factor`       | `number` | `2`      | Multiplier per attempt, at least `1` |
| `jitter`       | `number` | `0.2`    | Random spread, `0` to `1`            |
| `maxAttempts`  | `number` | No limit | Failures in a row before giving up   |

## Datagrams

Settings for UDP sockets, used throughout [UDP](/transports/udp).

### `DatagramBindOptions`

Passed to `DatagramBootstrap.bind` and `ReliableBootstrap.bind`.

| Option              | Type     | Default      | What it does                                       |
| ------------------- | -------- | ------------ | -------------------------------------------------- |
| `hostname`          | `string` | `'0.0.0.0'`  | Interface to bind                                  |
| `port`              | `number` | `0`          | Port, `0` for any free port                        |
| `receiveBufferSize` | `number` | The system's | Bytes of datagrams the kernel holds for the socket |
| `sendBufferSize`    | `number` | The system's | Bytes the kernel holds on the way out              |

The system may give you less than you ask for. On Linux the ceiling is `net.core.rmem_max` for the receive buffer and `net.core.wmem_max` for the send buffer, and when you get less, the channel logs `Socket buffer is smaller than asked` with both sizes.

### `DatagramConnectOptions`

Passed to `DatagramBootstrap.connect`, on top of every `DatagramBindOptions` field.

| Option           | Type     | Default  | What it does         |
| ---------------- | -------- | -------- | -------------------- |
| `remoteHostname` | `string` | Required | Peer host name or IP |
| `remotePort`     | `number` | Required | Peer port            |

If you leave `hostname` out, the socket binds every interface of the peer's address family, which is `0.0.0.0`, or `::` for an IPv6 peer.

## Codecs

Settings for the decoders and encoders in [Codecs](/guide/codecs). A value out of range throws a `RangeError` when you create the codec.

### `DecoderOptions`

Passed to the `ByteToMessageDecoder` constructor. Every built-in framing decoder takes these as well.

| Option          | Type      | Default             | What it does                                                         |
| --------------- | --------- | ------------------- | -------------------------------------------------------------------- |
| `maxCumulation` | `number`  | `16777216` (16 MiB) | Most bytes held while waiting for a whole frame                      |
| `pooled`        | `boolean` | `true`              | Hands frames out from a pool and takes them back after `channelRead` |

### `LengthFieldOptions`

For `LengthFieldBasedFrameDecoder`, on top of everything in `DecoderOptions`.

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

For `DelimiterBasedFrameDecoder`. `DelimiterBasedFrameDecoder.nulDelimiter` and `DelimiterBasedFrameDecoder.lineDelimiter` are ready-made delimiter lists.

| Option           | Type                    | Default  | What it does                    |
| ---------------- | ----------------------- | -------- | ------------------------------- |
| `maxFrameLength` | `number`                | Required | Longest frame                   |
| `delimiters`     | `readonly Uint8Array[]` | Required | Byte sequences that end a frame |
| `stripDelimiter` | `boolean`               | `true`   | Leaves the delimiter off        |

### Fixed length

Takes a single argument, as in `new FixedLengthFrameDecoder(frameLength)`.

| Option        | Type     | Default  | What it does        |
| ------------- | -------- | -------- | ------------------- |
| `frameLength` | `number` | Required | Size of every frame |

### String

`new StringDecoder(encoding)` takes the text encoding. `StringEncoder` takes nothing and always writes UTF-8.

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

Takes two arguments, as in `new ProtobufCodec<T>(type, accepts)`.

| Option    | Type                                 | Default  | What it does                 |
| --------- | ------------------------------------ | -------- | ---------------------------- |
| `type`    | `ProtobufType`                       | Required | A protobufjs message type    |
| `accepts` | `(message: unknown) => message is T` | Required | Picks the messages to encode |

### MessagePack

Takes two arguments, as in `new MessagePackCodec<T>(packer, accepts)`.

| Option    | Type                                 | Default  | What it does                    |
| --------- | ------------------------------------ | -------- | ------------------------------- |
| `packer`  | `MessagePacker`                      | Required | Object with `pack` and `unpack` |
| `accepts` | `(message: unknown) => message is T` | Required | Picks the messages to encode    |

### `HttpDecoderOptions`

Taken by `HttpRequestDecoder`, `HttpResponseDecoder`, `HttpServerCodec` and `HttpClientCodec`. [HTTP](/transports/http#limits) explains the limits.

`HttpServerCodec` also takes `answerBadRequests`, which is on by default. Turn it off to answer refused requests yourself.

| Option                 | Type     | Default | What it does                  |
| ---------------------- | -------- | ------- | ----------------------------- |
| `maxInitialLineLength` | `number` | `4096`  | Longest first line in bytes   |
| `maxHeaderSize`        | `number` | `8192`  | Largest header block in bytes |
| `maxChunkSize`         | `number` | `8192`  | Largest piece of a chunk      |

### HTTP aggregator

Takes a single argument, as in `new HttpObjectAggregator(maxContentLength)`.

| Option             | Type     | Default  | What it does          |
| ------------------ | -------- | -------- | --------------------- |
| `maxContentLength` | `number` | Required | Largest body in bytes |

### `WebSocketDecoderOptions`

For `WebSocketFrameDecoder`. [WebSocket](/transports/websocket#the-websocket-codec) shows the codec in use.

| Option                  | Type      | Default          | What it does                                                |
| ----------------------- | --------- | ---------------- | ----------------------------------------------------------- |
| `expectMaskedFrames`    | `boolean` | Required         | Expects masked frames from the other end, `true` on servers |
| `maxFramePayloadLength` | `number`  | `65536` (64 KiB) | Largest payload, at least `125`                             |
| `inPlace`               | `boolean` | `false`          | Decodes frames in the read buffer without copying           |

### `WebSocketEncoderOptions`

For `WebSocketFrameEncoder`.

| Option        | Type      | Default  | What it does                             |
| ------------- | --------- | -------- | ---------------------------------------- |
| `maskPayload` | `boolean` | Required | Masks outgoing frames, `true` on clients |

### `WebSocketServerOptions`

For `WebSocketServerProtocolHandler`. If you pass a plain string, it's used as `path`.

| Option                  | Type                | Default          | What it does                                      |
| ----------------------- | ------------------- | ---------------- | ------------------------------------------------- |
| `path`                  | `string`            | Required         | Path to upgrade on                                |
| `subprotocols`          | `readonly string[]` | `[]`             | Subprotocols it agrees to                         |
| `maxFramePayloadLength` | `number`            | `65536` (64 KiB) | Largest inbound payload                           |
| `inPlace`               | `boolean`           | `false`          | Decodes frames in the read buffer without copying |

### `WebSocketClientOptions`

For `WebSocketClientProtocolHandler`. If you pass a plain string, it's used as `uri`.

| Option                  | Type                | Default          | What it does                                      |
| ----------------------- | ------------------- | ---------------- | ------------------------------------------------- |
| `uri`                   | `string`            | Required         | Server URL, `ws`, `wss`, `http` or `https`        |
| `subprotocols`          | `readonly string[]` | `[]`             | Subprotocols to ask for, in order                 |
| `headers`               | `HttpHeaders`       | Empty            | Extra headers on the upgrade request              |
| `maxFramePayloadLength` | `number`            | `65536` (64 KiB) | Largest inbound payload                           |
| `inPlace`               | `boolean`           | `false`          | Decodes frames in the read buffer without copying |

## Handlers

Settings for the built-in handlers. [Handlers](/guide/handlers) and [Safety limits](/scaling/safety) show them in use.

### `IdleOptions`

For `IdleStateHandler`. A negative value throws a `RangeError`.

| Option       | Type     | Default | What it does                                     |
| ------------ | -------- | ------- | ------------------------------------------------ |
| `readerIdle` | `number` | `0`     | Quiet reads before an event, `0` for off         |
| `writerIdle` | `number` | `0`     | Quiet writes before an event, `0` for off        |
| `allIdle`    | `number` | `0`     | Quiet on both sides before an event, `0` for off |

### Timeouts

`ReadTimeoutHandler` and `WriteTimeoutHandler` take a single argument, as in `new ReadTimeoutHandler(timeout)`. A value that isn't positive and finite, or is above 2147483647 ms, throws a `RangeError`, and `IdleStateHandler` has the same upper limit.

| Option    | Type     | Default  | What it does                                                                 |
| --------- | -------- | -------- | ---------------------------------------------------------------------------- |
| `timeout` | `number` | Required | Quiet reads, or time for a flushed batch to reach the socket, before closing |

### `TrafficShapingOptions`

For `ChannelTrafficShapingHandler` and `GlobalTrafficShapingHandler`, both used under [Rate limits](/scaling/safety#rate-limits).

| Option       | Type     | Default | What it does                                |
| ------------ | -------- | ------- | ------------------------------------------- |
| `readLimit`  | `number` | `0`     | Bytes read a second, `0` for no limit       |
| `writeLimit` | `number` | `0`     | Bytes written a second, `0` for no limit    |
| `maxDelay`   | `number` | `15000` | Longest a single read or write waits, in ms |

### `MetricsOptions`

For `MetricsHandler`. [Metrics](/scaling/metrics) explains the numbers it gives you.

| Option   | Type      | Default | What it does                                       |
| -------- | --------- | ------- | -------------------------------------------------- |
| `timing` | `boolean` | `false` | Measures time spent in the handlers after this one |

### Logging

Takes a single argument, as in `new LoggingHandler(logger)`.

| Option   | Type             | Default             | What it does  |
| -------- | ---------------- | ------------------- | ------------- |
| `logger` | `Logger \| null` | The pipeline logger | Where it logs |

### `ConsoleLoggerOptions`

Passed as `new ConsoleLogger(options)`.

| Option  | Type       | Default  | What it does                                                       |
| ------- | ---------- | -------- | ------------------------------------------------------------------ |
| `level` | `LogLevel` | `'info'` | Quietest line printed, `'debug'`, `'info'`, `'warn'` or `'silent'` |

### `OffloadOptions`

For `OffloadHandler<I, O>`. [Worker threads](/scaling/workers#offloadhandler) shows it in use.

| Option        | Type                                 | Default  | What it does                           |
| ------------- | ------------------------------------ | -------- | -------------------------------------- |
| `pool`        | `WorkerPool<I, O>`                   | Required | Threads that do the work               |
| `accepts`     | `(message: unknown) => message is I` | Required | Picks the messages to offload          |
| `maxInFlight` | `number`                             | `16`     | Jobs per connection before reads pause |
| `transfer`    | `(message: I) => Transferable[]`     | None     | Buffers to move to the thread uncopied |

## Workers and processes

### `WorkerPoolOptions`

For `WorkerPool`, as set up in [Worker threads](/scaling/workers#workerpool).

| Option       | Type            | Default      | What it does                                                |
| ------------ | --------------- | ------------ | ----------------------------------------------------------- |
| `script`     | `string \| URL` | Required     | Script that starts a `WorkerService`                        |
| `workers`    | `number`        | One per core | Threads to start                                            |
| `maxQueued`  | `number`        | `1024`       | Jobs the pool holds, running or not                         |
| `jobTimeout` | `number`        | Off          | Time a thread gets for each job before it's replaced, in ms |

### `WorkerGroupOptions`

For `WorkerGroup`. There's an example in [Worker threads](/scaling/workers#workergroup).

| Option        | Type                               | Default         | What it does                             |
| ------------- | ---------------------------------- | --------------- | ---------------------------------------- |
| `script`      | `string \| URL`                    | Required        | Script each thread runs                  |
| `workers`     | `number`                           | One per core    | Threads to start                         |
| `shared`      | `SharedArrayBuffer`                | None            | Memory every thread can see              |
| `env`         | `Readonly<Record<string, string>>` | None            | Extra environment variables              |
| `argv`        | `readonly string[]`                | `[]`            | Extra arguments at the end of `Bun.argv` |
| `restart`     | `boolean`                          | `true`          | Start dead threads again                 |
| `stopTimeout` | `number`                           | `10000`         | Time a stopping thread gets, in ms       |
| `logger`      | `Logger`                           | `ConsoleLogger` | Where dead threads get reported          |

### `ClusterOptions`

For `Cluster`. [Clustering](/scaling/clustering) shows it in use.

| Option         | Type                               | Default      | What it does                                          |
| -------------- | ---------------------------------- | ------------ | ----------------------------------------------------- |
| `script`       | `string`                           | Required     | Entry file, run with `bun`                            |
| `workers`      | `number`                           | One per core | Processes to start                                    |
| `restart`      | `boolean`                          | `true`       | Restarts workers that exit                            |
| `argv`         | `readonly string[]`                | `[]`         | Arguments after the script path                       |
| `env`          | `Readonly<Record<string, string>>` | None         | Merged over the parent's environment                  |
| `stopTimeout`  | `number`                           | `10000`      | Time a stopping worker gets before it's killed, in ms |
| `readyTimeout` | `number`                           | `10000`      | Time `reload` waits for `Cluster.ready()`, in ms      |

Each worker also gets the environment variables `NETIFY_WORKER`, `NETIFY_WORKERS` and `NETIFY_CLUSTER`, which you can read back with `Cluster.workerId`, `Cluster.workerCount` and `Cluster.clusterId`.

### `ShardLinkOptions`

Passed to `ShardLink.open`, as in [Sharding](/scaling/sharding).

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

Settings for reliable UDP. [Reliable UDP](/transports/reliable#options) explains when to change them. A value out of range throws a `RangeError` when the handler is created.

### `ReliableOptions`

For `ReliableHandler`.

| Option           | Type                           | Default                        | What it does                                                    |
| ---------------- | ------------------------------ | ------------------------------ | --------------------------------------------------------------- |
| `role`           | `ReliableRole`                 | Required                       | `'server'` or `'client'`                                        |
| `server`         | `PacketAddress`                | Required on clients            | Address of the server to connect to                             |
| `lanes`          | `readonly LaneOptions[]`       | `ReliableHandler.defaultLanes` | Lanes, the same on both ends, `1` to `127`                      |
| `mtu`            | `number`                       | `1200`                         | Largest packet, `256` to `65507`                                |
| `timeout`        | `number`                       | `10000`                        | Silence before a peer is dropped                                |
| `keepalive`      | `number`                       | `1000`                         | Time without sending before an empty packet goes out            |
| `tick`           | `number`                       | `10`                           | How often resends and timeouts are checked                      |
| `ackDelay`       | `number`                       | `1`                            | Longest a lone ack waits                                        |
| `maxPeers`       | `number`                       | `4096`                         | Peers at once                                                   |
| `maxMessageSize` | `number`                       | `262144` (256 KiB)             | Largest message after joining fragments                         |
| `maxQueuedBytes` | `number`                       | `4194304` (4 MiB)              | Bytes queued per lane before `send` throws, plus 64 per message |
| `maxResends`     | `number`                       | `64`                           | Sends of one message before the peer is dropped                 |
| `window`         | `number`                       | `1024`                         | Reliable messages in flight per lane, `1` to `16384`            |
| `congestion`     | `boolean`                      | `false`                        | Starts with a small window and halves it on loss                |
| `maxSendRate`    | `number`                       | `0`                            | Bytes a second per peer, `0` for no limit                       |
| `pacing`         | `boolean`                      | `true`                         | Grows the data in flight as acks arrive                         |
| `encryption`     | `boolean \| EncryptionOptions` | `false`                        | Encrypts data packets on both ends                              |
| `simulate`       | `SimulateOptions`              | Off                            | Fakes loss and lag                                              |

The default lanes, `ReliableHandler.defaultLanes`, are `reliable-ordered` on lane 0 and `unreliable` on lane 1.

### `ReliableSettings`

Passed to `ReliableBootstrap.options`. It's `ReliableOptions` without `role` and `server`, which the bootstrap fills in from `bind` or `connect`. Every field is optional and uses the defaults above.

### `LaneOptions`

| Option     | Type       | Default  | What it does                                                                             |
| ---------- | ---------- | -------- | ---------------------------------------------------------------------------------------- |
| `delivery` | `Delivery` | Required | `'reliable-ordered'`, `'reliable-unordered'`, `'unreliable-sequenced'` or `'unreliable'` |

### `EncryptionOptions`

Passing `true` for `encryption` is the same as passing `{}`.

| Option            | Type         | Default      | What it does                            |
| ----------------- | ------------ | ------------ | --------------------------------------- |
| `keyPair`         | `KeyPair`    | A fresh pair | Own X25519 keys                         |
| `serverPublicKey` | `Uint8Array` | None         | Key a client expects the server to have |

### `SimulateOptions`

Once `simulate` is set, any field you leave out is `0`.

| Option      | Type     | Default | What it does                            |
| ----------- | -------- | ------- | --------------------------------------- |
| `loss`      | `number` | `0`     | Share of packets dropped, `0` to `1`    |
| `latency`   | `number` | `0`     | Delay added to every packet             |
| `jitter`    | `number` | `0`     | Extra random delay up to this           |
| `duplicate` | `number` | `0`     | Share of packets sent twice, `0` to `1` |

## WebSocket server

Settings for the native WebSocket server. [WebSocket](/transports/websocket) shows them in use.

### `WebSocketBootstrapOptions`

Passed to `WebSocketBootstrap.options`.

| Option                     | Type             | Default             | What it does                                     |
| -------------------------- | ---------------- | ------------------- | ------------------------------------------------ |
| `path`                     | `string`         | Any path            | Only upgrades requests for this path             |
| `tls`                      | `TLSOptions`     | None                | Certificates for `wss`                           |
| `reusePort`                | `boolean`        | `false`             | Lets several processes share the port            |
| `maxConnections`           | `number`         | No limit            | Open connections, extras get a `503`             |
| `maxConnectionsPerAddress` | `number`         | No limit            | Open connections from one IP, extras get a `429` |
| `maxPayloadLength`         | `number`         | `1048576` (1 MiB)   | Largest message a client can send                |
| `idleTimeout`              | `number`         | `120`               | Seconds of silence before Bun closes the socket  |
| `backpressureLimit`        | `number`         | `16777216` (16 MiB) | Bytes Bun queues before Netify holds sends       |
| `closeOnBackpressureLimit` | `boolean`        | `false`             | Closes a socket past the limit                   |
| `perMessageDeflate`        | `boolean`        | `false`             | Compresses messages                              |
| `sendPings`                | `boolean`        | `true`              | Pings idle sockets                               |
| `upgrade`                  | `UpgradeHandler` | Accepts everyone    | Checks each request before upgrading             |
| `controlFrames`            | `boolean`        | `false`             | Passes pings and pongs to the pipeline           |
| `pooled`                   | `boolean`        | `true`              | Reuses each channel's binary frame               |

A closing socket gets `closeTimeout` from `ChannelOptions` to send what's queued, and you set it through `childOptions`.

### `WebSocketBindOptions`

Passed to `WebSocketBootstrap.bind`.

| Option     | Type     | Default     | What it does                |
| ---------- | -------- | ----------- | --------------------------- |
| `hostname` | `string` | `'0.0.0.0'` | Interface to bind           |
| `port`     | `number` | Required    | Port, `0` for any free port |

### `UpgradeVerdict`

What the `upgrade` hook returns. The value of `accept` decides which of the other fields apply.

| Option    | Type          | Default  | What it does                                   |
| --------- | ------------- | -------- | ---------------------------------------------- |
| `accept`  | `boolean`     | Required | Lets the client in or turns it away            |
| `data`    | `unknown`     | `null`   | Kept as `WebSocketChannel.data`, when accepted |
| `headers` | `HeadersInit` | None     | Extra headers on the `101`, when accepted      |
| `status`  | `number`      | `403`    | Status to answer with, when refused            |

## Buffers

[ByteBuf](/guide/bytebuf) and [Game servers](/scaling/games#packing-state) show these in use.

### `QuantizerOptions`

For `Quantizer`. A value out of range throws a `RangeError`.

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
