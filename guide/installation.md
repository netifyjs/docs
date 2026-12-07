---
title: Installation
description: 'Install Netify with bun add and set up TypeScript. It needs Bun 1.2 or newer and has no runtime dependencies.'
---

# Installation

You need the package, a TypeScript config Bun is happy with, and a tiny server that logs connections to prove it all works.

```sh
bun add @netifyjs/netify
bun add -d @types/bun typescript
```

Bun 1.2.0 or newer is required, and there are no runtime dependencies. The MessagePack and Protobuf codecs each lean on a library, so if you want them later, install `msgpackr` or `protobufjs` yourself and hand Netify the packer or message type.

For a new project, `bun create @netifyjs` sets all of this up from a [starter](/cli/create).

There's no build output in the package, only TypeScript source. Bun runs it as is and your type checker compiles it alongside your own files.

## TypeScript settings

Netify uses this config itself. It's a sensible starting point.

::: code-group

```json [tsconfig.json]
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "Preserve",
    "moduleResolution": "bundler",
    "lib": ["ESNext"],
    "types": ["bun"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "verbatimModuleSyntax": true,
    "noImplicitOverride": true,
    "isolatedModules": true,
    "allowImportingTsExtensions": true,
    "skipLibCheck": true,
    "noEmit": true
  }
}
```

:::

If you'd rather keep your own config, three of these settings matter. Netify's imports end in `.ts`, which needs `allowImportingTsExtensions` and `noEmit`, and `types: ["bun"]` brings in Bun's socket types. Everything else is your call. Do turn on `noImplicitOverride`, though. It makes you write `override` on handler methods, and a misspelt `channelRaed` then fails to compile instead of silently never running.

::: warning
Leave `noUnusedParameters` off. With it on, `tsc` reports errors inside Netify's own source.
:::

## Check it works

::: code-group

```ts twoslash [server.ts]
import { ServerBootstrap, type Channel } from '@netifyjs/netify'

const server = await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    console.log(
      `Connection #${String(channel.id)} from ${channel.remoteAddress}`,
    )
  })
  .bind({ port: 9000 })

console.log(`Listening on ${String(server.port)}`)
```

:::

Start the server, then connect to it from a second terminal with `nc`:

```sh
bun server.ts
nc localhost 9000
```

Each connection prints a line. Typing into `nc` does nothing yet, since nothing on the server reads it.

## Next

- [Your first server](/guide/first-server) adds a handler that answers
