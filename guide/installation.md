---
title: Installation
description: 'Install Netify with bun add and set up TypeScript. It needs Bun 1.4 or newer and has no runtime dependencies.'
---

# Installation

```sh
bun add @netifyjs/netify
bun add -d @types/bun typescript
```

It needs Bun 1.4.0 or newer. The MessagePack and Protobuf codecs need `msgpackr` or `protobufjs`, which you install yourself.

For a new project, `bun create @netifyjs` sets this up from a [starter](/cli/create).

The package ships TypeScript source with no build output.

## TypeScript settings

Netify uses this config itself.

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

With your own config, you need `allowImportingTsExtensions` and `noEmit` for Netify's `.ts` imports, and `types: ["bun"]` for Bun's socket types. Turn on `noImplicitOverride` too. A misspelt `channelRaed` then fails to compile.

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

Start the server and connect from a second terminal:

```sh
bun server.ts
nc localhost 9000
```

Each connection prints a line. Typing into `nc` does nothing yet.

## Next

- [Your first server](/guide/first-server) adds a handler that answers
