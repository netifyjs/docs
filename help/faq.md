---
title: FAQ
description: 'Answers to common questions about Netify, from running on Node to browser clients, cores, async handlers and getting help.'
---

# FAQ

## Knowing Netty first

Netify borrows Netty's design and class names, but the docs don't expect you to know Netty. Every idea gets explained where it first comes up, starting with [How it works](/guide/how-it-works). If you have written Netty servers, [From Netty](/migrating/netty) lists what carries over and what changed.

## Running on Node

Netify runs on Bun only, version 1.2 or newer. It's built on Bun's own TCP, UDP and WebSocket servers, which Node doesn't have, and the package declares Bun in its `engines`. [Installation](/guide/installation) has the setup.

## Connecting from a browser

Browsers can't open raw TCP or UDP sockets, so a browser game talks to the server over WebSocket. `WebSocketBootstrap` runs a WebSocket server with the same pipelines and handlers as TCP, which lets one game serve desktop and browser players side by side. [WebSocket](/transports/websocket) shows the server, and the browser side uses the standard `WebSocket` class.

## TCP, UDP or reliable UDP

TCP fits most servers. It's ordered and reliable, and the easiest to debug. Fast action games that send positions many times a second often move to [reliable UDP](/transports/reliable), where a lost position update doesn't hold up everything behind it. Plain [UDP](/transports/udp) suits data you can afford to lose, and [Picking a transport](/scaling/games#picking-a-transport) compares all three for games.

## Players per process

It depends on how much each player sends and how much work your handlers do per message. There's no single number. The [performance page](/scaling/performance) has measured results, along with the commands to repeat them on your own hardware. For a real answer, load test with your own protocol and message rates.

## Using more than one core

A Bun process runs your JavaScript on one core. [`Cluster`](/scaling/clustering) runs your server file once per core, and all the processes share one port. When players on different processes need to talk to each other, [Sharding](/scaling/sharding) connects them.

## Using it in production

Netify is in beta. The API is settled, though feedback could still lead to a breaking change before 1.0. Pin the exact version in your `package.json` and read the release notes before you upgrade. [Deploying](/production/deploying) and [Safety limits](/scaling/safety) cover what to set up before real players connect.

## Existing SmartFox and Photon clients

Clients built for SmartFoxServer Pro, SmartFoxServer 2X and Photon can connect to Netify without changes, because the `@netifyjs/protocol` package speaks their wire protocols. Your server-side code moves to TypeScript classes. [Protocols](/protocols/introduction) explains how it fits together.

## Async work in a handler

Handlers run synchronously, and Netify doesn't wait for a promise your handler returns. If you `await` a database call, the next message from that client can arrive and be answered first. Call `channel.pauseReads()` before the first `await` and `channel.resumeReads()` in a `finally` to keep messages in order. [Async work](/guide/handlers#async-work) shows the pattern.

## Sending JSON

There's no built-in JSON codec, but it takes two small handlers on top of a framing decoder. Frame each message with a length prefix or a newline, then turn the text into objects and back. [Send JSON messages](/recipes/json) builds it step by step.

## Serving a website or an HTTP API

Use a web framework for that. Netify has HTTP codecs, but no router, and they're meant for a small endpoint next to a game server. Running a web framework and a Netify server in the same Bun process works fine, as long as they listen on different ports. [HTTP](/transports/http) shows what Netify's codecs can do.

## Writing plain JavaScript

Plain JavaScript works too. Bun runs Netify's TypeScript source whether your own files are `.ts` or `.js`. The docs use TypeScript because the type parameters on handlers catch mistakes early. To turn a sample into JavaScript, drop the types and keywords like `public`, `private` and `override`.

## Getting help

Open an issue on [GitHub](https://github.com/netifyjs/netify/issues). Include the Bun and Netify versions, the error message, and the smallest server that shows the problem. Check [Troubleshooting](/help/troubleshooting) first, since common errors and their fixes are listed there.
