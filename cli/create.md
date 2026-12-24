---
title: Create a project
description: 'Start a new Netify server or client on Bun or Node.js, with a starter and the extras you want.'
---

# Create a project

This writes a new server or client from one of the [starters](/cli/starters), installs it and makes the first git commit.

::: code-group

```sh [Bun]
bun create @netifyjs
```

```sh [Node.js]
npm create @netifyjs
```

:::

On Node.js you need 22.18 or newer, which runs TypeScript files directly.

It asks:

1. Where the project goes, `netify-app` by default
2. Server or client
3. Which starter
4. Bun or Node.js, starting on the one you ran it with
5. Which extras, all ticked to begin with
6. Whether to install packages now
7. Whether to start a git repository

Once it's done:

::: code-group

```sh [Bun]
cd netify-app
bun run dev
```

```sh [Node.js]
cd netify-app
npm run dev
```

:::

`dev` restarts on every save. Servers print their port and how to connect. Clients connect to the matching server on its default port.

The folder has to be empty or new. Its name becomes the package name and must be valid on npm, like `my-game`.

## Extras

| Extra             | What you get                                                  |
| ----------------- | ------------------------------------------------------------- |
| Strict TypeScript | A tsconfig with extra checks, like `noUncheckedIndexedAccess` |
| ESLint            | The strict type-checked rules from `typescript-eslint`        |
| Prettier          | Formatting with no semicolons and single quotes               |
| Tests             | The starter's test, run with `bun test` or Vitest             |

Without strict TypeScript you get a plain config with `strict` on. The strict checks match [Installation](/guide/installation#typescript-settings), plus a few more.

## Scripts

| Script              | What it does                                      | Comes with |
| ------------------- | ------------------------------------------------- | ---------- |
| `bun run dev`       | Runs the program and restarts on save             | Always     |
| `bun run start`     | Runs the program                                  | Always     |
| `bun run inspect`   | Runs it in the [inspector](/production/inspector) | Servers    |
| `bun run typecheck` | Checks types with `tsc`                           | Always     |
| `bun run lint`      | Runs ESLint                                       | ESLint     |
| `bun run format`    | Formats with Prettier                             | Prettier   |
| `bun test`          | Runs the tests                                    | Tests      |
| `bun run check`     | Runs every check you picked                       | Always     |

A Node.js project has the same scripts. Run them with `npm run`.

You get the newest Netify on npm.

## Without the questions

Each flag answers its question. With no terminal, nothing is asked, and the defaults are a server, every extra, an install and a git repository.

```sh
bun create @netifyjs my-bot --kind client --template websocket --no-prettier --no-git
```

npm needs `--` before the flags, and so do short ones like `-k` with Bun:

```sh
npm create @netifyjs my-bot -- --kind client --template websocket
```

| Option                  | What it does                          |
| ----------------------- | ------------------------------------- |
| `-k`, `--kind kind`     | `server` or `client`                  |
| `-t`, `--template name` | Picks the starter                     |
| `-r`, `--runtime name`  | `bun` or `node`                       |
| `--no-strict`           | Uses the plain tsconfig               |
| `--no-eslint`           | Leaves ESLint out                     |
| `--no-prettier`         | Leaves Prettier out                   |
| `--no-tests`            | Leaves the tests out                  |
| `--no-install`          | Skips installing packages             |
| `--no-git`              | Skips `git init` and the first commit |
| `-h`, `--help`          | Lists the options and starters        |
| `-v`, `--version`       | Prints the version                    |

Any extras flag skips the extras question. Extras you don't mention stay in.

## What you get

The TCP chat server with every extra looks like this:

```
my-game/
├── src/
│   ├── index.ts           starts the server
│   ├── server/index.ts    the server, with start and stop
│   └── chat/index.ts      the handler
├── tests/server/index.test.ts
├── eslint.config.ts
├── tsconfig.json
├── .prettierrc
├── .gitignore
└── package.json
```

`src/index.ts` stops the server on `SIGINT` or `SIGTERM`. The server class has `start(port)` and `stop()`, and tests start it on a free port.

A client starter has a class in `src/client` with `connect` and `close`. Its test starts its own small server.

## Next

- [Starters](/cli/starters)
- [Your first server](/guide/first-server)
