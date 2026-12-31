import { resolve } from 'node:path'

import { transformerTwoslash } from '@shikijs/vitepress-twoslash'
import { createFileSystemTypesCache } from '@shikijs/vitepress-twoslash/cache-fs'
import ts from 'typescript'
import {
  defineConfig,
  type HeadConfig,
  type MarkdownRenderer,
  type PageData,
  type SiteConfig,
} from 'vitepress'
import llmstxt from 'vitepress-plugin-llms'

import { Isolation } from './isolation/index.ts'
import { FenceLabel } from './markdown/fence/index.ts'
import { NAV, SIDEBAR } from './navigation/index.ts'
import { HiddenSetup } from './scripts/llms/index.ts'
import { THEME_DARK, THEME_LIGHT } from './shiki/index.ts'
import SOURCE from './source.json' with { type: 'json' }

/**
 * Where the docs are hosted
 */
const SITE = 'https://netifyjs.dev'

/**
 * Short hash of the share image
 */
const IMAGE_VERSION = new Bun.CryptoHasher('md5')
  .update(
    await Bun.file(resolve(import.meta.dirname, '../public/og.png')).bytes(),
  )
  .digest('hex')
  .slice(0, 8)

/**
 * The image shown when a page is shared
 */
const IMAGE = `${SITE}/og.png?v=${IMAGE_VERSION}`

/**
 * What search engines read about the project on the home page
 */
const STRUCTURED = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE}/#website`,
      name: 'NetifyJS',
      alternateName: ['netifyjs', 'Netify', 'netify.js'],
      url: `${SITE}/`,
    },
    {
      '@type': 'SoftwareSourceCode',
      '@id': `${SITE}/#software`,
      name: 'NetifyJS',
      alternateName: ['netifyjs', 'Netify', 'netify.js', '@netifyjs/netify'],
      description:
        'Netty-style networking for Bun and Node.js. Build TCP, UDP, WebSocket and HTTP servers with one pipeline, frame your own wire protocol and run it across every core.',
      keywords:
        'Bun, Node.js, TypeScript, Netty, networking, game server, multiplayer, TCP, UDP, WebSocket, Socket.IO alternative, game protocol',
      url: SITE,
      codeRepository: 'https://github.com/netifyjs/netify',
      sameAs: [
        'https://github.com/netifyjs/netify',
        'https://www.npmjs.com/package/@netifyjs/netify',
      ],
      programmingLanguage: 'TypeScript',
      runtimePlatform: ['Bun', 'Node.js'],
      license: 'https://opensource.org/licenses/MIT',
    },
    {
      '@type': 'SoftwareSourceCode',
      '@id': `${SITE}/#protocol`,
      name: 'NetifyJS protocol',
      alternateName: ['@netifyjs/protocol', 'netifyjs protocol'],
      description:
        'Packets, codecs and routing for writing your own game protocol on NetifyJS.',
      keywords:
        'game protocol, binary protocol, packet codec, packet dispatcher, multiplayer, Bun, TypeScript',
      url: `${SITE}/protocols/introduction`,
      isPartOf: { '@id': `${SITE}/#software` },
      programmingLanguage: 'TypeScript',
      runtimePlatform: ['Bun', 'Node.js'],
      license: 'https://opensource.org/licenses/MIT',
    },
  ],
})

/**
 * The address of a page
 * @param page the page
 * @returns Its full URL
 */
const urlOf = (page: PageData): string => {
  const path = page.relativePath
    .replace(/(^|\/)index\.md$/, '$1')
    .replace(/\.md$/, '')

  return `${SITE}/${path}`
}

/**
 * Tags that differ on every page
 * @param page the page
 * @returns The head tags
 */
const headOf = (page: PageData): HeadConfig[] => {
  const url = urlOf(page)
  const title =
    page.relativePath === 'index.md'
      ? 'NetifyJS | Real-time servers for Bun and Node.js'
      : `${page.title} | NetifyJS`
  const description = page.description

  return [
    ['link', { rel: 'canonical', href: url }],
    ['meta', { property: 'og:url', content: url }],
    ['meta', { property: 'og:title', content: title }],
    ['meta', { property: 'og:description', content: description }],
    ['meta', { name: 'twitter:title', content: title }],
    ['meta', { name: 'twitter:description', content: description }],
    ...(page.relativePath === 'index.md'
      ? [['script', { type: 'application/ld+json' }, STRUCTURED] as HeadConfig]
      : []),
  ]
}

export default defineConfig({
  /**
   * The site title
   */
  title: 'NetifyJS',
  /**
   * Every page title ends with the site name
   */
  titleTemplate: ':title | NetifyJS',
  /**
   * The page language
   */
  lang: 'en-GB',
  /**
   * The site description
   */
  description:
    'Netty-style networking for Bun and Node.js. Build TCP, UDP, WebSocket and HTTP servers with one pipeline, frame your own wire protocol and run it across every core.',
  /**
   * Extra head tags
   */
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['meta', { name: 'theme-color', content: '#000000' }],
    ['meta', { property: 'og:site_name', content: 'NetifyJS' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:locale', content: 'en_GB' }],
    ['meta', { property: 'og:image', content: IMAGE }],
    ['meta', { property: 'og:image:width', content: '1200' }],
    ['meta', { property: 'og:image:height', content: '630' }],
    [
      'meta',
      {
        property: 'og:image:alt',
        content: 'Netify. Real-time servers for Bun and Node.js.',
      },
    ],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['meta', { name: 'twitter:image', content: IMAGE }],
  ],
  /**
   * Adds the tags that change from page to page
   * @param context the page being rendered
   * @returns Extra head tags
   */
  transformHead: (context: { pageData: PageData }): HeadConfig[] =>
    headOf(context.pageData),
  /**
   * Markdown that isn't a page
   */
  srcExclude: ['README.md'],
  /**
   * The sitemap, written on build
   */
  sitemap: {
    /**
     * Where the site lives
     */
    hostname: SITE,
  },
  /**
   * Writes llms.txt and a Markdown copy of every page for AI tools
   */
  vite: {
    /**
     * Swaps the theme's dropdown for the one with columns
     */
    resolve: {
      alias: [
        {
          find: /^.*\/VPNavBarMenuGroup\.vue$/,
          replacement: resolve(
            import.meta.dirname,
            'theme/components/menu/index.vue',
          ),
        },
      ],
    },
    /**
     * Build plugins
     */
    plugins: [
      Isolation.plugin(),
      {
        /**
         * Plugin name
         */
        name: 'collect',
        /**
         * Frees the client pass before the server pass starts
         */
        closeBundle: (): void => {
          Bun.gc(true)
        },
      },
      llmstxt({
        /**
         * Where links point
         */
        domain: SITE,
        /**
         * Heading of llms.txt
         */
        title: 'NetifyJS',
        /**
         * Line under the heading
         */
        description:
          'A Netty-inspired networking framework for Bun and Node.js. TCP, UDP, reliable UDP and WebSocket servers with one handler model, built for game servers and their own wire protocols.',
        /**
         * Short pitch before the page list
         */
        details:
          "Install it with `bun add @netifyjs/netify` or `npm install @netifyjs/netify`. It ports Netty's channels, pipelines, handlers and codecs to TypeScript on Bun and Node.js, and adds clustering, sharding with player handoff, and gateways for multiplayer games. `@netifyjs/protocol` is a second package for writing your own game protocol, with packets, codecs and decorator routing.",
        /**
         * The landing page is all components
         */
        excludeIndexPage: true,
      }),
    ],
  },
  /**
   * Strips Twoslash setup from the Markdown copies
   */
  buildEnd: async (site: SiteConfig): Promise<void> => {
    await HiddenSetup.clean(site.outDir)
  },
  /**
   * The colour scheme
   */
  appearance: 'dark',
  /**
   * Whether links drop the .html
   */
  cleanUrls: true,
  /**
   * Whether pages show when they changed
   */
  lastUpdated: true,
  /**
   * The markdown settings
   */
  markdown: {
    /**
     * Blank callout titles, leaving the icon to say what kind it is
     */
    container: {
      /**
       * Tip title
       */
      tipLabel: ' ',
      /**
       * Info title
       */
      infoLabel: ' ',
      /**
       * Warning title
       */
      warningLabel: ' ',
      /**
       * Danger title
       */
      dangerLabel: ' ',
    },
    /**
     * Black and white, keywords in bold
     */
    theme: { light: THEME_LIGHT, dark: THEME_DARK },
    /**
     * Boxes tables and labels code blocks
     * @param markdown the Markdown renderer
     */
    config: (markdown: MarkdownRenderer): void => {
      markdown.renderer.rules['table_open'] = (): string =>
        '<div class="table">\n<table>\n'
      markdown.renderer.rules['table_close'] = (): string =>
        '</table>\n</div>\n'
      FenceLabel.install(markdown)
    },
    /**
     * Type checks code blocks against the real source
     */
    codeTransformers: [
      transformerTwoslash({
        /**
         * Shares checked blocks between the client and server passes of a build
         */
        ...(process.argv.includes('build')
          ? { typesCache: createFileSystemTypesCache() }
          : {}),
        /**
         * The compiler settings
         */
        twoslashOptions: {
          /**
           * The TypeScript options
           */
          compilerOptions: {
            /**
             * The language target
             */
            target: ts.ScriptTarget.ESNext,
            /**
             * The module format
             */
            module: ts.ModuleKind.Preserve,
            /**
             * How modules resolve
             */
            moduleResolution: ts.ModuleResolutionKind.Bundler,
            /**
             * Whether to check strictly
             */
            strict: true,
            /**
             * Whether optional properties are exact
             */
            exactOptionalPropertyTypes: true,
            /**
             * Whether overrides need the keyword
             */
            noImplicitOverride: true,
            /**
             * Whether imports can end in .ts
             */
            allowImportingTsExtensions: true,
            /**
             * Whether to skip output
             */
            noEmit: true,
            /**
             * Whether to skip library checks
             */
            skipLibCheck: true,
            /**
             * The global types
             */
            types: ['bun'],
            /**
             * Where netify.js and the protocol package are
             */
            paths: {
              '@netifyjs/netify': [resolve(SOURCE.root, 'src/index.ts')],
              '@netifyjs/netify/errors': [
                resolve(SOURCE.root, 'src/codec/error/index.ts'),
              ],
              '@netifyjs/netify/quantizer': [
                resolve(SOURCE.root, 'src/buffer/quantizer/index.ts'),
              ],
              '@netifyjs/protocol': [resolve(SOURCE.protocol, 'src/index.ts')],
              '@netifyjs/protocol/browser': [
                resolve(SOURCE.protocol, 'src/browser/index.ts'),
              ],
              '@netifyjs/protocol/browser/binary': [
                resolve(SOURCE.protocol, 'src/browser/binary/index.ts'),
              ],
              '@netifyjs/protocol/browser/json': [
                resolve(SOURCE.protocol, 'src/browser/json/index.ts'),
              ],
              '@netifyjs/protocol/browser/msgpack': [
                resolve(SOURCE.protocol, 'src/browser/msgpack/index.ts'),
              ],
              '@netifyjs/protocol/describe': [
                resolve(SOURCE.protocol, 'src/describe/index.ts'),
              ],
            },
          },
        },
      }),
    ],
  },
  /**
   * The theme settings
   */
  themeConfig: {
    /**
     * The title beside the logo
     */
    siteTitle: 'Netify',
    /**
     * The links along the top
     */
    nav: NAV,
    /**
     * The links down the side
     */
    sidebar: SIDEBAR,
    /**
     * The social links
     */
    socialLinks: [
      { icon: 'github', link: 'https://github.com/netifyjs/netify' },
    ],
    /**
     * The link to edit a page
     */
    editLink: {
      /**
       * Where each page is edited
       */
      pattern: 'https://github.com/netifyjs/docs/edit/main/:path',
      /**
       * The link text
       */
      text: 'Edit this page on GitHub',
    },
    /**
     * Labels on the previous and next links
     */
    docFooter: {
      /**
       * Back a page
       */
      prev: 'Previous',
      /**
       * Forward a page
       */
      next: 'Next',
    },
    /**
     * The search box
     */
    search: {
      /**
       * Built in the browser
       */
      provider: 'local',
      /**
       * Index settings
       */
      options: {
        /**
         * Indexes code blocks without Twoslash
         */
        _render: (source, env, markdown): string => {
          const html = markdown.render(HiddenSetup.strip(source), env)
          return env.frontmatter?.['search'] === false ? '' : html
        },
      },
    },
    /**
     * The footer
     */
    footer: {
      message: 'Released under the MIT licence.',
    },
  },
})
