---
title: 'Tutorial: build a multiplayer game server'
description: 'Build a small multiplayer game server with Netify and Bun, from a TCP chat server up to a browser client that moves dots around a shared room.'
---

# Build a multiplayer game server

Over four parts you'll build a tiny shared world where players log in with a name, pick a room and chat with whoever else is in it. Each player is a dot they move with the arrow keys, and everyone in the room sees it move. The finished server is one Bun process that speaks TCP and WebSocket, plus a web page to play in.

## What you need

- Bun 1.2 or newer.
- A project with Netify installed, as in [Installation](/guide/installation).
- `nc` (netcat) for the first part, and a browser for the last.

You don't need to know Netty, or anything about Netify yet. New pieces get explained where they first come up.

## How the parts fit

The whole server lives in one file, `server.ts`. Each part picks up the file where the last one left off and shows the new version in full (paste it over the old one), then goes through what changed.

The shape stays the same from the first part to the last. Each connection passes its bytes through a short chain of handlers, where the ones at the front turn bytes into messages and the one at the back is yours, holding the game logic. Later parts swap the front handlers for better ones and grow the game handler, but leave everything else as it was.

1. [A chat server](/tutorial/chat) is a TCP server that splits what clients type into lines and sends each line to everyone connected.
2. [Logins and rooms](/tutorial/rooms) moves to JSON messages in length-prefixed frames, adds a login step and lets players pick a room.
3. [A game loop](/tutorial/game) moves players 20 times a second and sends each room where its players are.
4. [A browser client](/tutorial/browser) adds a WebSocket server next to the TCP one, and a page with a canvas that draws the room.

## Next

Start with [A chat server](/tutorial/chat).
