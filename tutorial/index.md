---
title: 'Tutorial: build a multiplayer game server'
description: 'Build a small multiplayer game server with Netify on Bun or Node.js, from a TCP chat server up to a browser client that moves dots around a shared room.'
---

# Build a multiplayer game server

You'll build a shared world where players log in, pick a room, chat and move a dot with the arrow keys. It's one server process that speaks TCP and WebSocket, plus a web page to play in.

## What you need

A browser is enough for the first three parts. To follow along on your machine:

- Bun 1.4.4 or newer, or Node.js 22.15 or newer.
- A project with Netify installed, as in [Installation](/guide/installation).

You don't need to know Netty or Netify.

## How the parts fit

The server lives in `server.ts` and the client in `client.ts`. The first three parts run right on the page, and each shows the whole new version if you'd rather paste it into your project.

1. [A chat server](/tutorial/chat) splits what clients type into lines and sends each line to everyone.
2. [Logins and rooms](/tutorial/rooms) moves to JSON in length-prefixed frames and adds logins and rooms.
3. [A game loop](/tutorial/game) moves players 20 times a second and sends each room where its players are.
4. [A browser client](/tutorial/browser) adds a WebSocket server and a page with a canvas that draws the room.

## Next

Start with [A chat server](/tutorial/chat).
