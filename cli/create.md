---
title: Create a project
description: 'Start a new Netify server or client with bun create @netifyjs, a starter and the extras you want.'
---

# Create a project

`bun create @netifyjs` writes a new server or client from one of the [starters](/cli/starters), installs it and makes the first git commit.

```sh
bun create @netifyjs
```

It asks:

1. Where the project goes, `netify-app` by default
2. Server or client
3. Which starter
4. Which extras, all ticked to begin with
5. Whether to install packages now
6. Whether to start a git repository

Once it's done:

```sh
cd netify-app
bun run dev
```

`dev` restarts on every save. Servers print their port and how to connect. Clients connect to the matching server on its default port.

The folder has to be empty or new. Its name becomes the package name and must be valid on npm, like `my-game`.

## Extras

| Extra             | What you get                                                  |
| ----------------- | ------------------------------------------------------------- |
| Strict TypeScript | A tsconfig with extra checks, like `noUncheckedIndexedAccess` |
| ESLint            | The strict type-checked rules from `typescript-eslint`        |
| Prettier          | Formatting with no semicolons and single quotes               |
| Tests             | The starter's test, run with `bun test`                       |

Without strict TypeScript you get a plain config with `strict` on. The strict checks match [Installation](/guide/installation#typescript-settings), plus a few more.

## Scripts

| Script              | What it does                          | Comes with |
| ------------------- | ------------------------------------- | ---------- |
| `bun run dev`       | Runs the program and restarts on save | Always     |
| `bun run start`     | Runs the program                      | Always     |
| `bun run typecheck` | Checks types with `tsc`               | Always     |
| `bun run lint`      | Runs ESLint                           | ESLint     |
| `bun run format`    | Formats with Prettier                 | Prettier   |
| `bun test`          | Runs the tests                        | Tests      |
| `bun run check`     | Runs every check you picked           | Always     |

You get the newest Netify on npm. The SmartFox, Photon and sharded starters also get `@netifyjs/protocol`.

## Without the questions

Each flag answers its question. With no terminal, nothing is asked, and the defaults are a server, every extra, an install and a git repository.

```sh
bun create @netifyjs my-bot --kind client --template smartfox --no-prettier --no-git
```

| Option                  | What it does                          |
| ----------------------- | ------------------------------------- |
| `-k`, `--kind kind`     | `server` or `client`                  |
| `-t`, `--template name` | Picks the starter                     |
| `--no-strict`           | Uses the plain tsconfig               |
| `--no-eslint`           | Leaves ESLint out                     |
| `--no-prettier`         | Leaves Prettier out                   |
| `--no-tests`            | Leaves the tests out                  |
| `--no-install`          | Skips `bun install`                   |
| `--no-git`              | Skips `git init` and the first commit |
| `-h`, `--help`          | Lists the options and starters        |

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

## Secrets

A starter that needs secrets gets a `.env` with random values. Bun reads it at start and `.gitignore` keeps it out of git. Only the [Photon server](/cli/starters#photon-server) has one, for its token and HMAC keys.

In production, set them in the environment.

## Next

- [Starters](/cli/starters)
- [Your first server](/guide/first-server)
