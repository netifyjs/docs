---
title: Installation
description: 'Install Netify on Bun 1.4.4+ or Node.js 22.15+ and set up TypeScript, with no runtime dependencies.'
---

# Installation

::: code-group

```sh [Bun]
bun add @netifyjs/netify
bun add -d @types/bun typescript
```

```sh [Node.js]
npm install @netifyjs/netify
npm install -D @types/node typescript
```

:::

Netify needs Bun 1.4.4 or newer, or Node.js 22.15.0 or newer, and has no runtime dependencies. Optional codecs need their parser package installed separately: `msgpackr` for MessagePack, `protobufjs` for Protobuf, and `saxes` for XML on Node.js.

For a new project, `bun create @netifyjs` or `npm create @netifyjs` sets this up from a [starter](/cli/create).

Bun loads the TypeScript source directly. Node.js loads the compiled JavaScript and declaration files automatically through package exports, and Netify picks the active runtime adapter on startup.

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

On Bun, you need `allowImportingTsExtensions` and `noEmit` for Netify's `.ts` imports, and `types: ["bun"]` for Bun's socket types. On Node.js, use standard ESM (`"module": "NodeNext"`, `"moduleResolution": "NodeNext"`, `"types": ["node"]`) and you don't need `allowImportingTsExtensions`. Turn on `noImplicitOverride` on both so a misspelt `channelRaed` fails to compile.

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
# or on Node.js 22.15+
node server.ts
```

```sh
nc localhost 9000
```

Each connection prints a line. Typing into `nc` does nothing yet.

## Next

- [Your first server](/guide/first-server) adds a handler that answers
