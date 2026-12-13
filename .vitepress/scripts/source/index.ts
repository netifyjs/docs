import { exists, rm } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * The docs folder
 */
const DOCS = join(import.meta.dir, '../../..')

/**
 * Where the found location is written for the config
 */
const OUTPUT = join(DOCS, '.vitepress/source.json')

/**
 * The netify.js repository
 */
const REPOSITORY = 'https://github.com/netifyjs/netify'

/**
 * Where netify.js is cloned when there isn't a local copy
 */
const CLONE = join(DOCS, '.vitepress/cache/netify')

/**
 * The protocol package's repository
 */
const PROTOCOL_REPOSITORY = 'https://github.com/netifyjs/protocol'

/**
 * Where the protocol package is cloned when there isn't a local copy
 */
const PROTOCOL_CLONE = join(DOCS, '.vitepress/cache/protocol')

/**
 * Finds netify.js so code samples can be type checked against it
 * @class
 */
export class SourceLocator {
  /**
   * Uses NETIFY_DIR or a checkout next to the docs, otherwise clones it
   * @returns The netify.js folder
   */
  public static async locate(): Promise<string> {
    const candidates =
      process.env['NETIFY_DIR'] !== undefined
        ? [process.env['NETIFY_DIR']]
        : [join(DOCS, '../netify'), join(DOCS, '../../netify.js')]

    for (const local of candidates) {
      if (await exists(join(local, 'src/index.ts'))) return local
    }

    await rm(CLONE, { recursive: true, force: true })
    await Bun.$`git clone --quiet --depth 1 ${REPOSITORY} ${CLONE}`.quiet()
    await Bun.$`bun install --frozen-lockfile --ignore-scripts`
      .cwd(CLONE)
      .quiet()
    return CLONE
  }

  /**
   * Uses PROTOCOL_DIR or a checkout next to the docs, otherwise clones it
   * @returns The protocol package's folder
   */
  public static async protocol(): Promise<string> {
    const local = process.env['PROTOCOL_DIR'] ?? join(DOCS, '../protocol')
    if (await exists(join(local, 'src/index.ts'))) return local

    await rm(PROTOCOL_CLONE, { recursive: true, force: true })
    await Bun.$`git clone --quiet --depth 1 ${PROTOCOL_REPOSITORY} ${PROTOCOL_CLONE}`.quiet()
    return PROTOCOL_CLONE
  }

  /**
   * Writes where both packages are
   */
  public static async run(): Promise<void> {
    const root = await SourceLocator.locate()
    const protocol = await SourceLocator.protocol()

    await Bun.write(OUTPUT, `${JSON.stringify({ root, protocol }, null, 2)}\n`)
    console.log(`Using netify.js at ${root}`)
    console.log(`Using the protocol package at ${protocol}`)
  }
}

await SourceLocator.run()
