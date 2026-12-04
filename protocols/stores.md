---
title: Stores for SmartFox state
description: 'Keep SmartFox bans, buddy lists and flood counters in Redis or a database. Each one is a small contract you pass in the zone config.'
---

# Stores

A zone keeps bans, buddy lists and its warning and kick counts in memory. That's fine on one server that never restarts. With several servers, or players who reconnect to dodge a ban, give the zone a store for each.

## What has a store

| State                            | Pro option      | 2X option       | Contract                    |
| -------------------------------- | --------------- | --------------- | --------------------------- |
| Bans                             | `bans`          | `bans`          | `BanStore`                  |
| Buddy lists                      | `buddies.store` | `buddies.store` | `BuddyStore`, `RosterStore` |
| Warnings, kicks and flood counts | `counters`      | `counters`      | `CounterStore`              |

Every method returns a promise. Redis, Postgres and an HTTP service all fit.

Rooms, variables and who's online stay in memory. They belong to the worker that owns the zone, and the [link](/protocols/scaling) carries them to the other workers.

## Bans

A `BanStore` has three methods. The zone calls `find` on every login, `save` when a moderator or a filter bans someone, and `remove` when a ban is lifted or has run out.

This one keeps Pro bans in Postgres:

```ts twoslash
declare const smartfox: SmartFoxPro
// ---cut---
import { SQL } from 'bun'
import {
  type BanRecord,
  type BanStore,
  type SmartFoxPro,
  Zones,
} from '@netifyjs/protocol/smartfox/pro'

/**
 * Keeps bans in a table
 * @class
 */
class SqlBans implements BanStore {
  /**
   * Where the table lives
   */
  private readonly database: SQL

  /**
   * @param database connection the queries run on
   */
  public constructor(database: SQL) {
    this.database = database
  }

  /**
   * The ban on a name or address, or null
   * @param name who's asking to log in
   * @param address where they connected from
   */
  public async find(name: string, address: string): Promise<BanRecord | null> {
    const rows: BanRecord[] = await this.database`
      SELECT name, address, until FROM bans
      WHERE name = ${name} OR (address <> '' AND address = ${address})
      LIMIT 1`

    return rows[0] ?? null
  }

  /**
   * Saves a ban
   * @param record what to keep
   */
  public async save(record: BanRecord): Promise<void> {
    await this.database`
      INSERT INTO bans (name, address, until)
      VALUES (${record.name}, ${record.address}, ${record.until})
      ON CONFLICT (name) DO UPDATE
      SET address = EXCLUDED.address, until = EXCLUDED.until`
  }

  /**
   * Deletes the ban on a name
   * @param name who to forgive
   */
  public async remove(name: string): Promise<void> {
    await this.database`DELETE FROM bans WHERE name = ${name}`
  }
}

const zones = Zones.of(smartfox, {
  game: { bans: new SqlBans(new SQL(Bun.env['DATABASE_URL'] ?? '')) },
})
```

The table has `name` as its primary key, `address` as text and `until` as a nullable `double precision`. `until` is the clock time the ban ends in milliseconds, or null for a ban that never ends.

The 2X contract has the same three methods with different arguments. A 2X ban belongs to a zone and is tied to a name or to an address, so `find` and `remove` take the zone, the mode and the value, and the record carries a `reason`.

A ban saved on one server keeps a player out of all of them, because every server asks the store at login. Players already online aren't checked again. Kick them with the moderator request or from your own code.

## Counters

`CounterStore` has two methods.

```ts twoslash
type CounterStore = {
  hit(key: string, window: number): Promise<number>
  clear(key: string): Promise<void>
}
```

`hit` counts one more under a key and returns the total. The count ends `window` milliseconds after its first hit. `clear` starts it over. On Redis that's `INCR` with `PEXPIRE` in one script, and `DEL`.

```ts twoslash
import { type Channel } from '@netifyjs/netify'
import { SmartFoxPro, Zones } from '@netifyjs/protocol/smartfox/pro'

declare const smartfox: SmartFoxPro
declare const setup: (channel: Channel) => void
// ---cut---
import { RedisClient } from 'bun'
import { type CounterStore } from '@netifyjs/protocol/smartfox/pro'

/**
 * Counts in Redis
 * @class
 */
class RedisCounters implements CounterStore {
  /**
   * Adds one and starts the clock on a new count
   */
  private static readonly script: string = [
    "local total = redis.call('INCR', KEYS[1])",
    "if total == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end",
    'return total',
  ].join('\n')

  /**
   * Where the counts live
   */
  private readonly redis: RedisClient

  /**
   * @param redis connection the commands run on
   */
  public constructor(redis: RedisClient) {
    this.redis = redis
  }

  /**
   * Counts one more and gives the total
   * @param key what's being counted
   * @param window life of a count in ms
   */
  public async hit(key: string, window: number): Promise<number> {
    const total: unknown = await this.redis.send('EVAL', [
      RedisCounters.script,
      '1',
      key,
      String(Math.ceil(window)),
    ])
    if (typeof total !== 'number') throw new Error('Reply is invalid')

    return total
  }

  /**
   * Starts a count over
   * @param key what was being counted
   */
  public async clear(key: string): Promise<void> {
    await this.redis.del(key)
  }
}

const zones = Zones.of(
  smartfox,
  { game: { counters: new RedisCounters(new RedisClient()) } },
  { setup },
)
```

With a store set, the warnings and kicks behind the flood and words filters are counted there. Keys are built from the zone and the player's name, or their address for a guest. A reconnect doesn't reset them.

`MemoryCounterStore` is the same contract in memory, for tests.

## Shared flood limits

The flood rate itself is still counted in memory, per connection. It's a window of a second or a few lines, and the worker that owns the zone sees every request.

To count the rate in the store as well, set `shared` on the flood options. One player's limit then holds across reconnects and across servers that don't share a link.

```ts twoslash
import {
  type CounterStore,
  type ZoneConfig,
} from '@netifyjs/protocol/smartfox/x2'

declare const counters: CounterStore

const zone: ZoneConfig =
  // ---cut---
  {
    counters,
    flood: { limits: { PublicMessage: 4 }, shared: true },
  }
```

Each limited request waits for the store before it's handled. Requests on one connection keep their order. `shared` without `counters` throws `Counter store is missing` when the zone is built.

## When a store fails

A store that throws is logged through the zone's `logger` with the error attached. The zone carries on from memory.

| Failure          | What happens                                              |
| ---------------- | --------------------------------------------------------- |
| Saving a ban     | The player is still kicked                                |
| Looking up a ban | The login goes through, unless `banOutage` says otherwise |
| Counting         | That offence is counted in memory                         |
| Saving buddies   | The list in memory carries on                             |
| Loading buddies  | No list is opened, and the stored one is kept             |

A zone with `banOutage: 'refuse'` turns every login away while its ban store can't be reached. Pro sends the `unavailable` text from `messages`. 2X sends error 8, which the client shows as the zone being inactive.
