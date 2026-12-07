---
title: Troubleshooting
description: 'What Netify errors and surprises mean and how to fix them.'
---

# Troubleshooting

Each heading is the exact message where there is one. Errors reach handlers through `exceptionCaught`, and unhandled ones end up in the log. Give the last handler in each pipeline an `exceptionCaught`, like the one in [Errors](/guide/handlers#errors).

## Starting and connecting

### `Bind failed`

The `cause` says why. It's usually `EADDRINUSE`, often an older copy of your server. `fuser 7000/tcp` or `ss -ltnp` shows who holds the port.

Under [`Cluster`](/scaling/clustering), every worker after the first fails like this without `reusePort: true`. UDP can't share a port, so give each worker its own, as in [UDP on several cores](/scaling/clustering#udp-on-several-cores).

### `Connection failed`

With `ECONNREFUSED` in the `cause`, nothing listens there. Check the server is up, the port is right and it isn't bound to `127.0.0.1` while you connect from another machine.

### Connections close as soon as they open

The server hit `maxConnections` or `maxConnectionsPerAddress`. TCP closes the extra socket and logs nothing. `WebSocketBootstrap` sends `503` for the overall limit and `429` for the per address one.

Both limits are per process. Behind a proxy or NAT, many players share one address. Raise the per address limit, or limit at the proxy. See [Safety limits](/scaling/safety).

A setup function that throws also closes the connection. You'll usually see `Error was not handled` in the log.

### `Handler name is taken`

Two handlers in one pipeline have the same name. `Handler is not found` means the name you asked for isn't in the pipeline.

### `Packet is already handled`

From `@netifyjs/protocol`. Two `@on` methods on one `PacketDispatcher` handle the same packet class, often a subclass and its parent. Give each packet one handler.

## Reading

### `Error was not handled`

A handler threw or rejected and no `exceptionCaught` handled it. The `err` field has the real error. The connection stays open. Close it in your last handler's `exceptionCaught`.

### `Frame is too large`

A `DecoderError`. A frame passed `maxFrameLength`, or a line passed `maxLength` on `LineBasedFrameDecoder`. The connection closes.

Raise the limit to your largest real message. If every frame fails, check the length field offset and size in the [framing settings](/guide/codecs#framing).

### `Buffer is full`

A decoder held more than `maxCumulation` bytes without a whole message, and the connection closed. Either a client is trickling a huge body or `decode` never finds a frame. Set `maxCumulation` a little above your largest message.

### `Decoding failed`

Your `decode` threw something other than a `DecoderError`. The original is the `cause`, and the connection closes. `Index is out of range` in the cause means `decode` read past its bytes. Check `input.isReadable(size)` before each read.

### `Decoder did not read`

`decode` pushed a message without moving the reader index. Read or skip the bytes each message came from.

### `Varint is too large`

A `RangeError` from `readVarUint` or `readVarInt`. The stream is out of step or the client sent junk. Inside `decode` it's wrapped in `Decoding failed`.

### Replies arrive in the wrong order

Netify doesn't wait for a handler's promise, so a later reply can overtake a slow one. Call `channel.pauseReads()` before the first `await` and `channel.resumeReads()` in a `finally`, as in [Async work](/guide/handlers#async-work). `PacketDispatcher` already does this.

### `Read backlog is full`

More than `maxBacklogBytes` (1 MiB by default) arrived while reads were paused, and the channel closed. Usually a `resumeReads` outside a `finally`. On UDP, Bun can't stop the socket, so a short pause under load is enough.

### A message changes after you keep it

The framing decoders hand out pooled frames and take them back when `channelRead` returns. Read what you need first, `copy()` the frame, or `retain()` and later `release()` it (see [Pooled frames](/guide/bytebuf#pooled-frames)).

Set `NETIFY_DEBUG_FRAMES=1` and a released frame throws `Frame was released` where it's touched.

### `Read timed out`

A `ReadTimeoutError` from `ReadTimeoutHandler`. The client sent nothing for the whole timeout. Add a [heartbeat](/recipes/heartbeats) or raise the timeout. `Write timed out` comes from `WriteTimeoutHandler` when flushed bytes take too long to reach the socket.

## Writing

### The client never gets a reply

Usually a `write` with no flush. Use `writeAndFlush`, or `flush` in `channelReadComplete`.

Next most likely is an encoder added after your handler, which `context.write` never reaches. Add encoders first. That usually shows up as the next error.

### `Message type is not supported`

A `TypeError`. Something other than bytes reached the socket end. Add the encoder, or move it in front of the handler that writes.

### `Write queue is full`

A `QueueFullError`. More than `maxPendingBytes` (4 MiB by default) waited for one client, and the channel closed without sending the rest. Stop sending while `channel.isWritable` is false, or await `channel.writable()` (see [Backpressure](/guide/how-it-works#backpressure)). For games, [Slow readers](/scaling/safety#slow-readers) has lower limits.

### `Channel is closed`

`channel.flushed()` or `channel.writable()` rejected because the channel closed first. Normal when a client leaves mid-send. Catch it where you await, or check `channel.isActive` first.

### `Connection was reset`

Logged at debug level for `ECONNRESET` or `EPIPE`. Netify closes the channel and `channelInactive` runs. Nothing to fix unless it happens a lot.

## Closing and shutting down

### `close()` takes five seconds

A graceful close sends the queue first. If the client isn't reading, it waits `closeTimeout` (5 seconds by default) and cuts the socket. Use `channel.abort()` to skip the queue, or lower `closeTimeout`.

### Shutdown takes the whole timeout

`shutdownGracefully` waits up to 10 seconds by default for every channel to close. It fires a `ShutdownEvent` on each one. Close the channel in `userEventTriggered`, like in [Shut down cleanly](/recipes/shutdown).

### `Stop callback failed`

Your `Cluster.onStop` callback threw or rejected. The worker logs `err` and exits with code 1.

### `Worker is not ready`

A new worker crashed or didn't call `Cluster.ready()` within `readyTimeout`, and `cluster.reload()` gave up. Call `Cluster.ready()` after `bind`. With the default reload order the old worker keeps running. `Cluster is reloading` means a reload was already going.

## UDP

### `Socket buffer is smaller than asked`

The kernel capped `receiveBufferSize` or `sendBufferSize`. The log has both sizes. Raise `net.core.rmem_max` or `net.core.wmem_max`. See [Before you ship](/transports/udp#before-you-ship).

`Socket buffer was not set` means the resize failed, with the reason in `err`. The socket keeps the default size.

## Tests and tooling

### `bun test` doesn't exit

An open server or client keeps the process alive. Close servers in `afterEach` and clients at the end of each test. See [Testing](/production/testing).

### `tsc` reports errors inside Netify

Netify ships as TypeScript source, checked with your settings. `noUnusedParameters` is the usual one. Turn it off, or see the [TypeScript settings](/guide/installation#typescript-settings).

## Next

- [FAQ](/help/faq)
- [Safety limits](/scaling/safety) explains the limits behind several of these errors.
- Open an issue on [GitHub](https://github.com/netifyjs/netify/issues) with the message and a small example.
