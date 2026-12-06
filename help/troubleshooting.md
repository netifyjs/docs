---
title: Troubleshooting
description: 'What Netify error messages and surprises mean, why they happen and how to fix them, from Write queue is full to replies arriving out of order.'
---

# Troubleshooting

Search for the error or log message you got. Each heading is the exact text where there is one, followed by the cause and the fix.

Most errors reach your handlers through `exceptionCaught`, and the ones nothing handles end up in the log. If you haven't yet, give the last handler in each pipeline an `exceptionCaught` that logs the error and decides whether to close, like the one in [Errors](/guide/handlers#errors).

## Starting and connecting

### `Bind failed`

`bind` rejected, and the error's `cause` says why. The usual cause is `EADDRINUSE`. Something already listens on that port, and often it's an older copy of your own server that's still running. `fuser 7000/tcp` or `ss -ltnp` shows which process holds the port.

Under [`Cluster`](/scaling/clustering), every worker after the first fails like this when the server binds without `reusePort: true`. UDP sockets can't share a port at all, so give each worker its own, as [UDP on several cores](/scaling/clustering#udp-on-several-cores) does.

### `Connection failed`

A client's `connect` rejected. With `ECONNREFUSED` in the `cause`, nothing listens at that host and port. Check the server is up, that you connect to the port it printed, and that it isn't bound to `127.0.0.1` while you connect from another machine.

### Connections close as soon as they open

The server has hit `maxConnections` or `maxConnectionsPerAddress`. A TCP server closes the extra socket the moment it arrives and logs nothing. On `WebSocketBootstrap` the client gets a `503` for the overall limit and a `429` for the per address one.

Both limits count per process. Behind a proxy or a NAT, lots of players share one address, and a per address limit can lock out people who did nothing wrong. Raise it, or drop it and limit at the proxy. [Safety limits](/scaling/safety) has more on choosing them.

A setup function that throws also closes the connection straight away. Its error goes to `exceptionCaught` first, and you'll usually see `Error was not handled` in the log.

### `Handler name is taken`

You added two handlers with the same name to one pipeline. Each one has to be different, because names are how you find, replace and remove handlers later. `Handler is not found` is the opposite case: you asked for a name that isn't in the pipeline.

### `Packet is already handled`

From `@netifyjs/protocol`. Two `@on` methods added to one `PacketDispatcher` handle the same packet class, which often happens when a subclass gets added next to the class it extends. Give each packet one handler.

## Reading

### `Error was not handled`

A warning from the end of the pipeline. A handler threw, or a promise it returned rejected, and no `exceptionCaught` handled the error. The warning's `err` field has the real error. The connection stays open, which is rarely what you want after a failure. Add an `exceptionCaught` to your last handler and close the channel there.

### `Frame is too large`

A `DecoderError` from a framing decoder. A client sent a frame bigger than `maxFrameLength`, or a line longer than `maxLength` on `LineBasedFrameDecoder`. The decoder passes the error to `exceptionCaught` and the connection closes.

If the client is yours and the message is real, raise the limit to the largest message your protocol sends. If not, the limit did its job. A length field decoder set up with the wrong offset or field size also reads garbage as a huge length, so check the [framing settings](/guide/codecs#framing) when every frame fails.

### `Buffer is full`

A decoder held more than `maxCumulation` bytes without finding a whole message, and the connection closed. A client may be trickling in a huge body, or your `decode` may never recognise a complete frame. Set `maxCumulation` a little above your largest message.

### `Decoding failed`

Your `decode` threw something other than a `DecoderError`, and Netify wrapped it. The original error is the `cause`, and like every decoder error it closes the connection. A `RangeError` with `Index is out of range` in the cause means `decode` read past the bytes it had. Check `input.isReadable(size)` before each read and return when the frame isn't complete yet.

### `Decoder did not read`

Your `decode` pushed a message without moving the reader index. The base class stops there, since calling `decode` again on the same bytes would loop forever. Read or skip the bytes each message came from.

### `Varint is too large`

A `RangeError` from `readVarUint` or `readVarInt`. The bytes don't hold a valid varint. Usually the stream is out of step with what the decoder expects, or the client is sending junk. Thrown inside `decode`, it reaches you wrapped in `Decoding failed`.

### Replies arrive in the wrong order

An async handler awaited something and Netify moved on to the next message in the meantime. Netify doesn't wait for promises a handler returns. A quick reply to a later message can overtake a slow one. Call `channel.pauseReads()` before the first `await` and `channel.resumeReads()` in a `finally`, as in [Async work](/guide/handlers#async-work). `PacketDispatcher` from `@netifyjs/protocol` already pauses reads around async handlers.

### `Read backlog is full`

Reads were paused and more than `maxBacklogBytes` (1 MiB by default) arrived before they resumed. The channel closes. A handler either held reads for too long or forgot to resume them, and a `resumeReads` outside a `finally` is the usual culprit. On UDP, where Bun can't stop the socket, a short pause under heavy traffic is enough.

### A message changes after you keep it

You stored a `ByteBuf` from `channelRead`, or read it after an `await`, and later it holds another message's bytes. The framing decoders hand out pooled frames and take them back as soon as `channelRead` returns. Read what you need first, `copy()` the frame, or call `retain()` and later `release()` (see [Pooled frames](/guide/bytebuf#pooled-frames)).

Set `NETIFY_DEBUG_FRAMES=1` while you look for it. A frame used after it went back to the pool then throws `Frame was released` at the line that touched it.

### `Read timed out`

A `ReadTimeoutError` from `ReadTimeoutHandler`. The client sent nothing for the whole timeout and the channel closed. If the client was only quiet, like a player idling in a menu, have it send a [heartbeat](/recipes/heartbeats) or give the timeout more room. `Write timed out` is the outbound version from `WriteTimeoutHandler`, raised when flushed bytes take too long to reach the socket.

## Writing

### The client never gets a reply

The most common cause is a `write` with no flush. `write` only queues the message, and it waits until something flushes. Use `writeAndFlush`, or call `flush` in `channelReadComplete`.

The next most common is an encoder in the wrong place. An encoder added after your handler never sees the message, since `context.write` only passes the outbound handlers between your handler and the socket. Add encoders before the handlers that write through them. That mistake usually shows up as the next error.

### `Message type is not supported`

A `TypeError` in `exceptionCaught`. Something other than bytes reached the socket end of the pipeline, like a string or an object that no encoder turned into a `ByteBuf` or `Uint8Array`. Add the encoder, or move it in front of the handler that writes, as above.

### `Write queue is full`

A `QueueFullError`. More than `maxPendingBytes` (4 MiB by default) waited to go out to one client, and the channel closed without sending what was left. The client stopped reading, or its connection is too slow for what you send. Watch `channel.isWritable` and stop sending to that client when it goes false, or wait on `channel.writable()` (both are in [Backpressure](/guide/how-it-works#backpressure)). In a game, a lower limit catches a dead client sooner, and [Slow readers](/scaling/safety#slow-readers) has the settings.

### `Channel is closed`

A promise from `channel.flushed()` or `channel.writable()` rejected because the channel closed before it could settle. A client that leaves mid-send causes this, which is normal. Catch it where you await, or check `channel.isActive` before you start a long send.

### `Connection was reset`

This one is logged at debug level. The client went away without closing cleanly, which shows up as `ECONNRESET` or `EPIPE`. Netify closes the channel and `channelInactive` runs as usual. There's nothing to fix unless it happens a lot, in which case look at the client or the network between you.

## Closing and shutting down

### `close()` takes five seconds

A graceful close sends what's queued before it ends the socket. When the client isn't reading, the queue never empties and the close waits for `closeTimeout` (5 seconds by default) before it cuts the socket. Use `channel.abort()` when you don't need the queued bytes to arrive, or lower `closeTimeout` in the channel options.

### Shutdown takes the whole timeout

`shutdownGracefully` waits for every channel to close or for its timeout, 10 seconds by default. It fires a `ShutdownEvent` on each channel, and if no handler closes the channel when it sees one, the server waits out the full time. Close channels in `userEventTriggered` when the event arrives, like the handler in [Shut down cleanly](/recipes/shutdown).

### `Stop callback failed`

The callback you gave `Cluster.onStop` threw or rejected. The worker logs this and exits with code 1. The `err` field has what went wrong.

### `Worker is not ready`

`cluster.reload()` gave up because a new worker crashed or didn't call `Cluster.ready()` within `readyTimeout`. Call `Cluster.ready()` after `bind` in your server file. Players aren't affected, because with the default reload order the old worker keeps running. `Cluster is reloading` means you called `reload` while another one was still going.

## UDP

### `Socket buffer is smaller than asked`

You asked for a `receiveBufferSize` or `sendBufferSize` bigger than the kernel allows, and it gave you less. The log line has both sizes. Raise `net.core.rmem_max` or `net.core.wmem_max` on the host. [Before you ship](/transports/udp#before-you-ship) shows why the receive buffer matters.

`Socket buffer was not set` means the resize failed completely, and its `err` field says why. The socket still works with the system's default size.

## Tests and tooling

### `bun test` doesn't exit

A server or client from a test is still open, and an open socket keeps the process alive. Close servers in `afterEach` and clients at the end of each test. [Testing](/production/testing) has the setup.

### `tsc` reports errors inside Netify

Netify ships as TypeScript source, and your compiler checks it with your settings. `noUnusedParameters` is the one that trips it up. Turn it off, or see the [TypeScript settings](/guide/installation#typescript-settings) Netify uses itself.

## Next

- [FAQ](/help/faq) answers the questions newcomers ask most.
- [Safety limits](/scaling/safety) explains the limits behind several of these errors.
- If your problem isn't here, open an issue on [GitHub](https://github.com/netifyjs/netify/issues) with the message and a small example.
