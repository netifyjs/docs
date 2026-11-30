import { defineLoader } from 'vitepress'

/**
 * Where npm keeps the package's versions
 */
const REGISTRY = 'https://registry.npmjs.org/@netifyjs/netify'

/**
 * The newest published release
 */
export type Release = {
  /**
   * Version on npm's latest tag, or null
   */
  readonly version: string | null
}

/**
 * The bits of npm's package document the site uses
 */
type Packument = {
  /**
   * Versions by tag
   */
  readonly 'dist-tags'?: Readonly<Record<string, string>>
}

/**
 * The type of the loaded data
 */
declare const data: Release
export { data }

/**
 * Asks npm for the latest version
 * @class
 */
export class ReleaseReader {
  /**
   * The latest version, or null
   */
  public static async read(): Promise<Release> {
    try {
      const response = await fetch(REGISTRY, {
        /**
         * Smaller document with only what installs need
         */
        headers: { accept: 'application/vnd.npm.install-v1+json' },
      })
      if (!response.ok) return { version: null }

      const packument = (await response.json()) as Packument
      return { version: packument['dist-tags']?.['latest'] ?? null }
    } catch {
      return { version: null }
    }
  }
}

/**
 * Loads the version at build time
 */
export default defineLoader({
  /**
   * Reads it, or falls back to null
   */
  async load(): Promise<Release> {
    return ReleaseReader.read()
  },
})
