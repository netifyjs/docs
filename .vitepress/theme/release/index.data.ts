import { defineLoader } from 'vitepress'

import { type Release, ReleaseReader } from '#theme/utils/release/index.ts'

/**
 * The type of the loaded data
 */
declare const data: Release
export { data }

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
