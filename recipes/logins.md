---
title: Log players in
description: 'Hold back every message until a player logs in, check passwords asynchronously, time out slow clients and refuse duplicate logins.'
---

# Log players in

A login handler holds back every message until the player has logged in.

## The server

The protocol is lines of text. The first line has to be `login <name> <password>`.

```ts twoslash
import {
  AttributeKey,
  ConsoleLogger,
  InboundHandlerAdapter,
  LineBasedFrameDecoder,
  ServerBootstrap,
  StringDecoder,
  StringEncoder,
  type Channel,
  type HandlerContext,
} from '@netifyjs/netify'

const logger = new ConsoleLogger()

/**
 * A logged in player
 */
export type Player = {
  /**
   * The account name
   */
  readonly name: string
}

/**
 * Where each channel keeps its player
 */
export const PLAYER: AttributeKey<Player> = new AttributeKey<Player>('player')

/**
 * Accounts and who's online right now
 * @class
 */
export class Accounts {
  /**
   * Password hashes by name
   */
  private readonly hashes: Map<string, string>

  /**
   * Online players by name
   */
  private readonly online: Map<string, Channel>

  /**
   * Starts with nobody
   */
  public constructor() {
    this.hashes = new Map<string, string>()
    this.online = new Map<string, Channel>()
  }

  /**
   * Adds an account
   * @param name the account name
   * @param password stored as a hash
   */
  public async register(name: string, password: string): Promise<void> {
    this.hashes.set(name, await Bun.password.hash(password))
  }

  /**
   * Whether the password matches
   * @param name the account name
   * @param password what the client sent
   */
  public async check(name: string, password: string): Promise<boolean> {
    const hash = this.hashes.get(name)
    if (hash === undefined) return false

    return Bun.password.verify(password, hash)
  }

  /**
   * Whether someone's already playing as this name
   * @param name the account name
   */
  public isOnline(name: string): boolean {
    return this.online.has(name)
  }

  /**
   * Marks a player online until their channel closes
   * @param name the account name
   * @param channel their connection
   */
  public claim(name: string, channel: Channel): void {
    this.online.set(name, channel)

    void channel.closed.then((): void => {
      this.online.delete(name)
    })
  }
}

/**
 * Lets nothing through until a login works
 * @class
 */
export class LoginHandler extends InboundHandlerAdapter<string> {
  /**
   * Milliseconds a client gets to log in
   */
  public static readonly timeout: number = 10_000

  /**
   * Where logins are checked
   */
  private readonly accounts: Accounts

  /**
   * The login deadline, or null
   */
  private timer: Timer | null

  /**
   * @param accounts where logins are checked
   */
  public constructor(accounts: Accounts) {
    super()

    this.accounts = accounts
    this.timer = null
  }

  /**
   * Starts the clock
   * @param context where this handler sits
   */
  public override channelActive(context: HandlerContext): void {
    this.timer = setTimeout((): void => {
      context.writeAndFlush('Too slow\n')
      void context.close()
    }, LoginHandler.timeout)

    context.fireChannelActive()
  }

  /**
   * Stops the clock if they leave
   * @param context where this handler sits
   */
  public override channelInactive(context: HandlerContext): void {
    this.stop()

    context.fireChannelInactive()
  }

  /**
   * Stops the clock once logged in
   */
  public handlerRemoved(): void {
    this.stop()
  }

  /**
   * Checks a login line and steps aside if it works
   * @param context where this handler sits
   * @param line one line of text
   */
  public override async channelRead(
    context: HandlerContext,
    line: string,
  ): Promise<void> {
    const [command, name, password] = line.split(' ')
    if (command !== 'login' || name === undefined || password === undefined) {
      context.writeAndFlush('Log in first\n')
      return
    }

    const channel = context.channel
    channel.pauseReads()

    try {
      const valid = await this.accounts.check(name, password)
      if (!channel.isActive) return

      const reason = this.refusal(name, valid)
      if (reason !== null) {
        context.writeAndFlush(`${reason}\n`)
        return
      }

      this.accounts.claim(name, channel)
      channel.attributes.set<Player>(PLAYER, { name })
      context.writeAndFlush(`Welcome, ${name}\n`)
      context.pipeline.remove(context.name)
    } finally {
      channel.resumeReads()
    }
  }

  /**
   * Why a login can't go ahead, or null
   * @param name the account name
   * @param valid whether the password matched
   */
  private refusal(name: string, valid: boolean): string | null {
    if (!valid) return 'Wrong name or password'
    if (this.accounts.isOnline(name)) return 'Already logged in'

    return null
  }

  /**
   * Clears the deadline
   */
  private stop(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }
}

/**
 * Handles commands from logged in players
 * @class
 */
export class GameHandler extends InboundHandlerAdapter<string> {
  /**
   * Echoes the line with the player's name
   * @param context where this handler sits
   * @param line one line of text
   */
  public override channelRead(context: HandlerContext, line: string): void {
    const player = context.channel.attributes.get<Player>(PLAYER)
    if (player === null) return

    context.writeAndFlush(`${player.name}: ${line}\n`)
  }

  /**
   * Logs the error and hangs up
   * @param context where this handler sits
   * @param error what went wrong
   */
  public override exceptionCaught(
    context: HandlerContext,
    error: unknown,
  ): void {
    logger.warn({ err: error, channel: context.channel.id }, 'Channel failed')
    void context.close()
  }
}

const accounts = new Accounts()
await accounts.register('alice', 'wonderland')

await new ServerBootstrap()
  .childHandler((channel: Channel): void => {
    channel.pipeline
      .addLast<LineBasedFrameDecoder>(
        'framer',
        new LineBasedFrameDecoder({ maxLength: 1024 }),
      )
      .addLast<StringDecoder>('decoder', new StringDecoder())
      .addLast<StringEncoder>('encoder', new StringEncoder())
      .addLast<LoginHandler>('login', new LoginHandler(accounts))
      .addLast<GameHandler>('game', new GameHandler())
  })
  .bind({ port: 7000 })
```

Try it with `nc localhost 7000`. Anything before `login alice wonderland` gets `Log in first`. After the welcome, every line comes back with the name in front.

## How the gate works

`LoginHandler` never calls `fireChannelRead` and `GameHandler` sees nothing. Once the login succeeds it removes itself with `context.pipeline.remove(context.name)`.

`Accounts` is one instance shared by every connection. Each channel gets its own `LoginHandler`, because it keeps a timer for that connection.

## Waiting for the check

Netify doesn't wait for a promise a handler returns. Without `pauseReads`, a chat line sent with the login would reach `LoginHandler` during the password check and get `Log in first`.

`channel.pauseReads()` before the `await` holds later lines back until `resumeReads()`. By then the handler is gone and the lines reach `GameHandler` in order. The resume sits in `finally`, or a database error would leave the channel paused for good. There's more in [Async work](/guide/handlers#async-work).

After the `await`, the handler checks `channel.isActive`. The client or the login timer might have closed it.

## Refusing a second login

The duplicate check runs after the `await`, right before `claim`. Nothing can cut in between them, and two logins for one account can't both pass.

Some games let the new login win instead. `Accounts` could keep the old channel and close it:

```ts
const old = this.online.get(name)
if (old !== undefined) void old.close()
```

`claim` then overwrites the entry. The old channel's `closed` handler runs a moment later and would delete the new entry, so check the map still holds the old channel first.

## Clients that never log in

The timer starts in `channelActive` and closes the connection after ten seconds. It stops in `handlerRemoved` once the login works and in `channelInactive` if the client leaves first. You need both, because closing a channel never calls `handlerRemoved`.

The timer counts from connect. A `ReadTimeoutHandler` only notices silence, and a client could keep sending lines without logging in.

## Checking against an HTTP API

When accounts live in another service, give `Accounts.check` a `fetch` with a timeout. Otherwise a hanging service leaves reads paused until the login timer fires.

```ts twoslash
/**
 * Checks logins against the account service
 * @class
 */
export class RemoteAccounts {
  /**
   * Where the account service listens
   */
  private readonly url: string

  /**
   * @param url base address of the service
   */
  public constructor(url: string) {
    this.url = url
  }

  /**
   * Whether the service accepts the login
   * @param name the account name
   * @param password what the client sent
   */
  public async check(name: string, password: string): Promise<boolean> {
    const response = await fetch(`${this.url}/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, password }),
      signal: AbortSignal.timeout(3000),
    })

    return response.ok
  }
}
```

A timeout or network error rejects, the `finally` resumes reads and the error reaches `exceptionCaught`. `GameHandler` closes the connection there.

## Over WebSocket

Browser clients usually log in over HTTP and connect with a token. `WebSocketBootstrap` can check it in its `upgrade` hook and you won't need a gate handler (see [Checking a client before it gets in](/transports/websocket#checking-a-client-before-it-gets-in)).

## Next

- [Rooms and broadcasts](/recipes/rooms) puts logged in players into rooms.
- Channel attributes are explained under [Pipeline](/guide/pipeline#attributes).
- [Spot dead connections](/recipes/heartbeats) drops players who go quiet after logging in.
