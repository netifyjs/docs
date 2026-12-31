---
title: 'Tutorial: a chat server'
description: 'Build a TCP chat server with Netify that splits input into lines, sends each line to everyone and says when people join or leave.'
---

# A chat server

Anyone who connects can type a line and everyone else sees it with the sender's name in front.

## The server

Press Run, then type in either client and it shows up in the other. You can edit the code too.

<Playground sample="chat">
<template #server>

<<< @/samples/chat/server.ts{ts twoslash}

</template>
<template #client>

<<< @/samples/chat/client.ts{ts twoslash}

</template>
</Playground>

## On your machine

Save the two files in your project and run each command in its own terminal. Use `node` in place of `bun` if that's what you have.

```sh
bun server.ts
bun client.ts
bun client.ts
```

`nc localhost 9000` works as a client too.

## The pipeline

TCP is a stream of bytes. Two lines can arrive in one read, or one line across two. Something has to put the pieces back together.

Every connection is a `Channel` with its own pipeline, a list of handlers that each do one job. Bytes from the socket pass through them in order, and writes travel the other way.

The function you give `childHandler` builds the pipeline for each new connection:

| Name      | Class                   | Job                                                      |
| --------- | ----------------------- | -------------------------------------------------------- |
| `framer`  | `LineBasedFrameDecoder` | Holds bytes until it has a whole line, then passes it on |
| `decoder` | `StringDecoder`         | Turns the line's bytes into a `string`                   |
| `encoder` | `StringEncoder`         | Turns the strings you write into bytes                   |
| `chat`    | `ChatHandler`           | Your code, which sees one `string` per line              |

A write from `ChatHandler` moves towards the front, passing `StringEncoder`. Add the encoder after `ChatHandler` and the socket would refuse the raw string.

The framer strips each newline and every reply adds one back. Always give it a `maxLength`, or a client that never sends a newline makes the server buffer forever. A longer line raises an error and the connection closes.

Every `ChatHandler` shares the one `everyone` group created outside `childHandler`.

## The handler

`ChatHandler` extends `SimpleInboundHandler<string>`. `accepts` says which messages it wants, and they arrive in `messageReceived` typed as `string`.

`channelActive` runs once the client has connected. The welcome goes through `context.writeAndFlush`. The "joined" note goes out before the channel joins the group, so the newcomer doesn't hear it.

A `ChannelGroup` is a set of channels you write to in one call. Its `writeAndFlush` sends through each member's pipeline. `ChannelGroup.except(context.channel)` picks everyone but the sender.

`channelInactive` runs once when the connection closes, whoever hung up. The handler removes the channel first so the "left" note only reaches people still there.

`writeAndFlush` returns straight away and Netify sends the bytes once the current read is done. There's more under [Writing](/guide/how-it-works#writing).

Errors from any handler end up in `exceptionCaught`, including the framer's overlong line. This one logs it with a `ConsoleLogger` and closes the connection. Without it, Netify logs the error and keeps the connection open.

Names are `guest` plus the channel's id for now.

## Next

- [Logins and rooms](/tutorial/rooms) gives players names and rooms, and moves to JSON messages.
- [Handlers](/guide/handlers) lists every callback a handler can override.
