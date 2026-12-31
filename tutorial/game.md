---
title: 'Tutorial: a game loop'
description: 'Add a 20 tick a second game loop to the Netify server, with clamped movement input, encode-once broadcasts and slow clients handled.'
---

# A game loop

Players now have a position on a map. The server moves everyone 20 times a second and sends each room where its players are.

## Ticks

On each tick the server updates the world and sends every player what they can see. Traffic stays steady however busy players are.

This server ticks every 50 milliseconds. Players send a `move` with a direction when they press or release a key, and the server applies it on each tick.

## The server

Press Run, then type `/move 1 0` in a client to walk right.

<Playground sample="game">
<template #server>

<<< @/samples/game/server.ts{ts twoslash}

</template>
<template #client>

<<< @/samples/game/client.ts{ts twoslash}

</template>
</Playground>

## Moving

`ClientMessage` has a new `move` message with a direction in `dx` and `dy`. `ServerMessage` has a `state` message with each player's name and position.

A `move` only sets the player's direction. `step` moves them by `Player.speed` on the next tick, so a client sending more `move`s doesn't run faster.

`steer` clamps the direction to -1 to 1, and `step` keeps the position inside the room. A client can send `{"type":"move","dx":1000,"dy":0}`, and the server owns the positions either way.

Players get a random spot when they join a room.

## The tick

`setInterval` calls `World.tick` every 50 milliseconds, which calls `Room.tick` on each room. An empty room returns straight away. Otherwise it steps each player and sends one `state` message to the room.

The room only has a `ChannelGroup`. It reads each channel's `Player` attribute from the last part.

## Encoding once

`Room.send` runs every member's encoders. For state sent 20 times a second, that's one `JSON.stringify` per player per tick.

`ChannelGroup.broadcast` skips the pipelines and puts the same bytes in every member's buffer without copying. The tick encodes the state once.

The prepender doesn't run either, so the bytes need their own length prefix. `prefixed` writes it into a `ByteBuf`, Netify's growable byte buffer. Without it, the client's framer reads the first 4 bytes of JSON as a length.

A room of 50 players sends about 2 KB a tick as JSON. [Packed as bits](/scaling/games#packing-state) with a number for each name, it's about 350 bytes.

## Slow clients

Bytes for a slow player pile up in memory. Past the high water mark, 64 KiB by default, `channel.isWritable` turns false until they catch up. The tick's `keepingUp` matcher skips those players, since the next tick replaces anything queued.

Chat still queues through `writeAndFlush`. Past `maxPendingBytes` (4 MiB by default), Netify passes a `QueueFullError` to `exceptionCaught` and closes the connection, and the handler only logs it. Both limits are under [Backpressure](/guide/how-it-works#backpressure).

## Trying it

The client prints a `state` message 20 times a second, and has a `/move` command to steer.

```sh
bun client.ts ben lobby
```

Type `/move 1 0` and `x` goes up by 5 a tick until it reaches 640. `/move 0 0` stops.

```text
{"type":"state","players":[{"name":"ben","x":312,"y":140}]}
{"type":"state","players":[{"name":"ben","x":317,"y":140}]}
{"type":"state","players":[{"name":"ben","x":322,"y":140}]}
```

## Next

- [A browser client](/tutorial/browser) draws the room in a web page.
- [Entities](/protocols/entities) sends each player only what changed near them.
- [Movement](/protocols/movement) makes it smooth.
- [Game servers](/scaling/games) goes further with zones, packed state and picking a transport.
