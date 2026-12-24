import { type DefaultTheme } from 'vitepress'

/**
 * The links along the top
 */
export const NAV: DefaultTheme.NavItem[] = [
  { text: 'Guide', link: '/guide/introduction', activeMatch: '^/guide/' },
  { text: 'Tutorial', link: '/tutorial/', activeMatch: '^/tutorial/' },
  {
    text: 'Protocols',
    link: '/protocols/introduction',
    activeMatch: '^/protocols/',
  },
  { text: 'Scaling', link: '/scaling/games', activeMatch: '^/scaling/' },
  { text: 'Reference', link: '/reference/api', activeMatch: '^/reference/' },
]

/**
 * The links down the side
 */
export const SIDEBAR: DefaultTheme.Sidebar = [
  {
    text: 'Getting started',
    items: [
      { text: 'Introduction', link: '/guide/introduction' },
      { text: 'Installation', link: '/guide/installation' },
      { text: 'Your first server', link: '/guide/first-server' },
      { text: 'How it works', link: '/guide/how-it-works' },
    ],
  },
  {
    text: 'CLI',
    items: [
      { text: 'Create a project', link: '/cli/create' },
      { text: 'Starters', link: '/cli/starters' },
    ],
  },
  {
    text: 'Tutorial',
    items: [
      { text: 'Overview', link: '/tutorial/' },
      {
        text: '<span class="step">01</span>A chat server',
        link: '/tutorial/chat',
      },
      {
        text: '<span class="step">02</span>Logins and rooms',
        link: '/tutorial/rooms',
      },
      {
        text: '<span class="step">03</span>A game loop',
        link: '/tutorial/game',
      },
      {
        text: '<span class="step">04</span>A browser client',
        link: '/tutorial/browser',
      },
    ],
  },
  {
    text: 'More',
    items: [
      {
        text: 'Building blocks',
        collapsed: true,
        items: [
          { text: 'Handlers', link: '/guide/handlers' },
          { text: 'Pipelines', link: '/guide/pipeline' },
          { text: 'ByteBuf', link: '/guide/bytebuf' },
          { text: 'Codecs', link: '/guide/codecs' },
          { text: 'Clients', link: '/guide/clients' },
        ],
      },
      {
        text: 'How to',
        collapsed: true,
        items: [
          { text: 'Send JSON messages', link: '/recipes/json' },
          { text: 'Log players in', link: '/recipes/logins' },
          { text: 'Rooms and broadcasts', link: '/recipes/rooms' },
          { text: 'Spot dead connections', link: '/recipes/heartbeats' },
          { text: 'Rate limits', link: '/recipes/limits' },
          { text: 'Shut down cleanly', link: '/recipes/shutdown' },
        ],
      },
      {
        text: 'Transports',
        collapsed: true,
        items: [
          { text: 'TCP', link: '/transports/tcp' },
          { text: 'UDP', link: '/transports/udp' },
          { text: 'Reliable UDP', link: '/transports/reliable' },
          { text: 'WebSocket', link: '/transports/websocket' },
          { text: 'HTTP', link: '/transports/http' },
        ],
      },
      {
        text: 'Protocols',
        collapsed: true,
        items: [
          { text: 'Introduction', link: '/protocols/introduction' },
          { text: 'Quick start', link: '/protocols/quickstart' },
          { text: 'Packets', link: '/protocols/packets' },
          { text: 'Servers', link: '/protocols/servers' },
          { text: 'Clients', link: '/protocols/clients' },
          { text: 'Browser', link: '/protocols/browser' },
          { text: 'Entities', link: '/protocols/entities' },
          { text: 'Movement', link: '/protocols/movement' },
          { text: 'Resume', link: '/protocols/resume' },
          { text: 'Formats', link: '/protocols/formats' },
          { text: 'UDP', link: '/protocols/udp' },
          { text: 'Versions', link: '/protocols/versions' },
          { text: 'Guards', link: '/protocols/guards' },
          { text: 'Your own protocol', link: '/protocols/custom' },
          { text: 'Across cores', link: '/protocols/scaling' },
        ],
      },
      {
        text: 'Scaling',
        collapsed: true,
        items: [
          { text: 'Game servers', link: '/scaling/games' },
          { text: 'Clustering', link: '/scaling/clustering' },
          { text: 'Sharding', link: '/scaling/sharding' },
          { text: 'Adding and removing shards', link: '/scaling/membership' },
          { text: 'Worker threads', link: '/scaling/workers' },
          { text: 'Metrics', link: '/scaling/metrics' },
          { text: 'Performance', link: '/scaling/performance' },
          { text: 'Making a server fast', link: '/scaling/tuning' },
        ],
      },
      {
        text: 'Going live',
        collapsed: true,
        items: [
          { text: 'Inspector', link: '/production/inspector' },
          { text: 'Testing', link: '/production/testing' },
          { text: 'Deploying', link: '/production/deploying' },
          { text: 'Safety limits', link: '/scaling/safety' },
          { text: 'Troubleshooting', link: '/help/troubleshooting' },
          { text: 'FAQ', link: '/help/faq' },
        ],
      },
      {
        text: 'Migrating',
        collapsed: true,
        items: [
          { text: 'From 1.x to 2.0', link: '/migrating/v2' },
          { text: 'From Netty', link: '/migrating/netty' },
          { text: 'From Socket.IO', link: '/migrating/socketio' },
          { text: 'From ws', link: '/migrating/ws' },
          { text: 'From node:net', link: '/migrating/net' },
        ],
      },
      {
        text: 'Reference',
        collapsed: true,
        items: [
          { text: 'API', link: '/reference/api' },
          { text: 'Options', link: '/reference/options' },
        ],
      },
    ],
  },
]
