---
title: Create a project
description: 'Start a new Netify server or client with bun create @netifyjs. Pick a starter and the extras you want, like strict TypeScript, ESLint, Prettier and tests.'
---

# Create a project

`bun create @netifyjs` writes a new server or client from one of the [starters](/cli/starters), installs it and makes the first git commit.

```sh
bun create @netifyjs
```

It asks you a few things, one at a time:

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

`dev` restarts the program whenever you save a file. Each server starter prints the port it's on and how to connect to it, and each client connects to the matching server starter on its default port.

The folder has to be empty or not exist yet. Its name becomes the package name and has to be valid on npm. `my-game` works and `My Game` doesn't.

## Extras

| Extra             | What you get                                                  |
| ----------------- | ------------------------------------------------------------- |
| Strict TypeScript | A tsconfig with extra checks, like `noUncheckedIndexedAccess` |
| ESLint            | The strict type-checked rules from `typescript-eslint`        |
| Prettier          | Formatting with no semicolons and single quotes               |
| Tests             | The starter's test, run with `bun test`                       |

Untick strict TypeScript and you get a plain config with `strict` on. The checks it adds match the ones in [Installation](/guide/installation#typescript-settings), plus a few more.

## Scripts

| Script              | What it does                                     | Comes with |
| ------------------- | ------------------------------------------------ | ---------- |
| `bun run dev`       | Runs the program and restarts it on every change | Always     |
| `bun run start`     | Runs the program                                 | Always     |
| `bun run typecheck` | Checks types with `tsc`                          | Always     |
| `bun run lint`      | Runs ESLint                                      | ESLint     |
| `bun run format`    | Formats everything with Prettier                 | Prettier   |
| `bun test`          | Runs the tests                                   | Tests      |
| `bun run check`     | Runs every check you picked in one go            | Always     |

Netify comes in at the newest version on npm. The SmartFox, Photon and sharded starters get `@netifyjs/protocol` too.

## Without the questions

A flag answers its question, and the CLI only asks about what's left. With no terminal attached, nothing gets asked. Anything missing then falls back to a server, every extra, an install and a git repository.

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

Giving any of the extras flags skips the extras question, and the extras you didn't mention stay in.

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

`src/index.ts` starts the server and stops it on `SIGINT` or `SIGTERM`. The server is a class with `start(port)` and `stop()`, and the tests start it on a free port. They won't clash with a server you have running.

A client starter has a class in `src/client` with `connect` and `close`, and its test starts a small server of its own to talk to.

## Secrets

A starter that needs secrets gets a `.env` with fresh random values. Bun reads it on its own when the program starts, and `.gitignore` keeps it out of git. Right now that's only the [Photon server](/cli/starters#photon-server), which needs a token key and an HMAC key.

For production, set the values in your deployment's environment.

## Next

- [Starters](/cli/starters) lists what each starter builds
- [Your first server](/guide/first-server) walks through a server by hand
