---
title: 'Tutorial: logins and rooms'
description: 'Switch the chat server to JSON messages in length-prefixed frames, then add a login step, rooms and per-player state.'
---

# Logins and rooms

Players now log in with a name and chat with whoever shares their room. Messages become JSON, each with a `type`.

## Why lines stop being enough

A line framer has to scan every byte for the newline and can't tell a message's size until it ends. Binary data can contain the newline byte too.

With a length prefix, each message starts with 4 bytes that give its size:

```text
00 00 00 1d  {"type":"login","name":"ben"}
```

The framer knows how much to wait for and can turn away an oversized message before buffering it.

## The server

Both files are new versions of the last part. Run them here, or paste them over yours.

<Playground sample="rooms">
<template #server>

<<< @/samples/rooms/server.ts{ts twoslash}

</template>
<template #client>

<<< @/samples/rooms/client.ts{ts twoslash}

</template>
</Playground>

## The new pipeline

The line framer is gone, and two pairs of handlers have joined the string codecs:

| Name          | Class                          | Job                                                  |
| ------------- | ------------------------------ | ---------------------------------------------------- |
| `framer`      | `LengthFieldBasedFrameDecoder` | Waits for a whole frame and strips its 4-byte prefix |
| `prepender`   | `LengthFieldPrepender`         | Puts a 4-byte length in front of everything you send |
| `decoder`     | `StringDecoder`                | Turns a frame's bytes into a `string`                |
| `encoder`     | `StringEncoder`                | Turns a `string` into bytes                          |
| `jsonDecoder` | `JsonDecoder`                  | Parses the string and checks it's a `ClientMessage`  |
| `jsonEncoder` | `JsonEncoder`                  | Turns a `ServerMessage` into a JSON string           |
| `game`        | `GameHandler`                  | Logins, rooms and chat                               |

Reads go down the table and writes go back up it. Each handler only acts on the type it knows and passes everything else along.

`maxFrameLength` counts the prefix too. A frame over 4096 bytes raises an error and closes the connection.

## Messages

`ClientMessage` and `ServerMessage` are unions on `type`, and a `switch` on `message.type` tells TypeScript which fields are there.

`JsonDecoder` and `JsonEncoder` extend `MessageToMessageDecoder` and `MessageToMessageEncoder`. You fill in `accepts` and the `decode` or `encode` step.

`JSON.parse` accepts any JSON, so `valid` checks the fields before the message goes further. A schema library like Zod or Valibot can do this instead. If parsing or checking fails, a `DecoderError` goes to `exceptionCaught` and the connection closes.

## Logging in

`messageReceived` handles `login` first and refuses anything else until the player has logged in.

`refusal` returns the reason a login can't go ahead, or null. Names are 1 to 16 letters, digits or underscores. `World.names` holds every name in use. A refusal goes back as a `refused` message and the connection stays open.

## Per-player state

Every channel has `attributes`, a small typed map. An `AttributeKey<Player>` names an entry, and `attributes.get<Player>(playerKey)` returns a `Player`, or null before login.

A field on `GameHandler` would work too. The attribute lets other code reach the player through the channel, which the game loop in the next part needs.

## Rooms

`World` creates three rooms up front, each with its own `ChannelGroup`. Joining takes the player out of their old room, adds them to the new group and tells everyone in it, the player included. `Room.send` only writes to that room's group.

## Cleaning up

`channelInactive` takes the player out of their room and frees their name. Forget the name and a player who drops can't log back in with it.

## Trying it

`nc` can't write the length prefix, so `client.ts` uses Netify's `Bootstrap`. It's the client side of `ServerBootstrap` and takes the same codecs. It prints each message as JSON and sends each line you type as chat.

On your machine, run the server and start two clients with a name and a room each.

```sh
bun server.ts
bun client.ts ben lobby
bun client.ts megan lobby
```

```text
{"type":"welcome","rooms":["lobby","forest","cave"]}
{"type":"joined","room":"lobby","name":"megan"}
{"type":"chat","name":"ben","text":"hello"}
```

Start a third client called `ben` and it gets `{"type":"refused","reason":"Name is taken"}`.

## Next

- [A game loop](/tutorial/game) puts the players on a map and moves them 20 times a second.
- [Codecs](/guide/codecs) covers the other framers and encoders Netify comes with.
