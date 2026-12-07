import { resolve } from 'node:path'

import { transformerTwoslash } from '@shikijs/vitepress-twoslash'
import ts from 'typescript'
import { defineConfig, type HeadConfig, type PageData } from 'vitepress'
import llmstxt from 'vitepress-plugin-llms'

import { NAV, SIDEBAR } from './navigation/index.ts'
import { THEME_DARK, THEME_LIGHT } from './shiki/index.ts'
import SOURCE from './source.json' with { type: 'json' }

/**
 * Where the docs are hosted
 */
const SITE = 'https://netifyjs.dev'

/**
 * The image shown when a page is shared
 */
const IMAGE = `${SITE}/og.png`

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
        'A Netty-inspired networking framework for Bun, for TCP, UDP, reliable UDP and WebSocket servers, with ready-made SmartFoxServer and Photon protocols.',
      keywords:
        'Bun, TypeScript, Netty, networking, game server, multiplayer, TCP, UDP, WebSocket, Socket.IO alternative, SmartFoxServer, SFS2X, Photon, game protocol',
      url: SITE,
      codeRepository: 'https://github.com/netifyjs/netify',
      sameAs: [
        'https://github.com/netifyjs/netify',
        'https://www.npmjs.com/package/@netifyjs/netify',
      ],
      programmingLanguage: 'TypeScript',
      runtimePlatform: 'Bun',
      license: 'https://opensource.org/licenses/MIT',
    },
    {
      '@type': 'SoftwareSourceCode',
      '@id': `${SITE}/#protocol`,
      name: 'Netify protocols',
      alternateName: ['@netifyjs/protocol'],
      description:
        'SmartFoxServer Pro, SmartFoxServer 2X and Photon servers for Netify, and the parts for writing your own game protocol.',
      keywords:
        'SmartFoxServer Pro, SmartFoxServer 2X, SFS2X, Photon Realtime, Photon Server, BlueBox, game protocol, Bun, TypeScript',
      url: `${SITE}/protocols/introduction`,
      isPartOf: { '@id': `${SITE}/#software` },
      programmingLanguage: 'TypeScript',
      runtimePlatform: 'Bun',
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
      ? 'NetifyJS | Netty-inspired networking for Bun'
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
    'A Netty-inspired networking framework for Bun, for TCP, UDP, reliable UDP and WebSocket servers, with ready-made SmartFoxServer and Photon protocols.',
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
        content: "Netify, networking for game servers on Bun",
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
     * Build plugins
     */
    plugins: [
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
          'A Netty-inspired networking framework for Bun. TCP, UDP, reliable UDP and WebSocket servers with one handler model, built for game servers. SmartFoxServer and Photon protocols come ready-made.',
        /**
         * Short pitch before the page list
         */
        details:
          "Install it with `bun add @netifyjs/netify`. It ports Netty's channels, pipelines, handlers and codecs to TypeScript on Bun, and adds clustering, sharding with player handoff, and gateways for multiplayer games. `@netifyjs/protocol` is a second package with SmartFoxServer Pro, SmartFoxServer 2X and Photon servers that existing clients connect to, and the parts for writing your own protocol.",
        /**
         * The landing page is all components
         */
        excludeIndexPage: true,
      }),
    ],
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
     * Type checks code blocks against the real source
     */
    codeTransformers: [
      transformerTwoslash({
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
              '@netifyjs/protocol': [resolve(SOURCE.protocol, 'src/index.ts')],
              '@netifyjs/protocol/scale': [
                resolve(SOURCE.protocol, 'src/scale/index.ts'),
              ],
              '@netifyjs/protocol/photon': [
                resolve(SOURCE.protocol, 'src/photon/index.ts'),
              ],
              '@netifyjs/protocol/smartfox/pro': [
                resolve(SOURCE.protocol, 'src/smartfox/pro/index.ts'),
              ],
              '@netifyjs/protocol/smartfox/x2': [
                resolve(SOURCE.protocol, 'src/smartfox/x2/index.ts'),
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
     * The search box
     */
    search: { provider: 'local' },
    /**
     * The footer
     */
    footer: {
      message: 'Released under the MIT licence.',
    },
  },
})
