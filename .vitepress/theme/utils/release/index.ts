import { onMounted, readonly, ref, type Ref } from 'vue'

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
 * Latest version shared by every component on the page
 * @class
 */
export class LatestRelease {
  /**
   * Version on show, or null
   */
  private static readonly current: Ref<string | null> = ref<string | null>(null)

  /**
   * Set once npm has been asked in this browser
   */
  private static checked = false

  /**
   * Version that updates from npm after the page loads
   * @param built version read when the site was built
   */
  public static use(built: string | null): Readonly<Ref<string | null>> {
    if (LatestRelease.current.value === null) {
      LatestRelease.current.value = built
    }

    onMounted((): void => {
      if (LatestRelease.checked) return
      LatestRelease.checked = true
      void LatestRelease.refresh()
    })

    return readonly(LatestRelease.current)
  }

  /**
   * Swaps in npm's latest version if it can be reached
   */
  private static async refresh(): Promise<void> {
    const release = await ReleaseReader.read()

    if (release.version === null) return
    LatestRelease.current.value = release.version
  }
}
