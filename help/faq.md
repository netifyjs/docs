---
title: FAQ
description: 'Short answers to common questions about Netify.'
---

# FAQ

## Knowing Netty first

You don't need it. Every idea is explained where it comes up, starting with [How it works](/guide/how-it-works). If you know Netty, see [From Netty](/migrating/netty).

## Running on Node

Yes. Netify supports Node.js 22.15 and newer alongside Bun 1.4.4 and newer. It picks the runtime automatically and uses Node's built-in sockets and Netify's own WebSocket server. See [Installation](/guide/installation).

## Connecting from a browser

Browsers can't open raw sockets, so use WebSocket. `WebSocketBootstrap` runs the same pipelines and handlers as TCP. See [WebSocket](/transports/websocket). The browser uses the standard `WebSocket` class.

## TCP, UDP or reliable UDP

TCP fits most servers and is the easiest to debug. Fast action games often move to [reliable UDP](/transports/reliable), where a lost update doesn't block the rest. Plain [UDP](/transports/udp) suits data you can lose. [Picking a transport](/scaling/games#picking-a-transport) compares them.

## Players per process

It depends on your message rates and handler work. The [performance page](/scaling/performance) has measured results and the commands to repeat them. Load test with your own protocol.

## Using more than one core

A Bun or Node process uses one core. [`Cluster`](/scaling/clustering) runs one process per core on a shared port. [Sharding](/scaling/sharding) connects players across processes.

## Using it in production

Yes. Netify follows semantic versioning from 1.0, ships with strict default limits and includes graceful draining, clustering and metrics. Read the release notes before upgrading and see [Deploying](/production/deploying) and [Safety limits](/scaling/safety).

## Writing a game protocol

`@netifyjs/protocol` has the parts: packets and formats, a codec base, and a dispatcher that calls your methods for each packet. It runs on Netify's clustering and sharding like any other pipeline. See [Protocols](/protocols/introduction).

## Async work in a handler

Netify doesn't wait for a handler's promise, so a later message can be answered first. Call `channel.pauseReads()` before the first `await` and `channel.resumeReads()` in a `finally`. See [Async work](/guide/handlers#async-work).

## Sending JSON

There's no built-in JSON codec. Add two small handlers on top of a length prefix or newline decoder. [Send JSON messages](/recipes/json) builds it.

## Serving a website or an HTTP API

Use a web framework. Netify's HTTP codecs have no router and suit a small endpoint next to a game server. Both can run in one process on different ports. See [HTTP](/transports/http).

## Writing plain JavaScript

That works on both Bun and Node.js. To convert a sample, drop the types and `public`, `private` and `override`.

## Getting help

Check [Troubleshooting](/help/troubleshooting) first. Then open an issue on [GitHub](https://github.com/netifyjs/netify/issues) with the runtime and Netify versions, the error and the smallest server that shows it.
