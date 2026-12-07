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
    collapsed: false,
    items: [
      { text: 'Introduction', link: '/guide/introduction' },
      { text: 'Installation', link: '/guide/installation' },
      { text: 'Your first server', link: '/guide/first-server' },
      { text: 'How it works', link: '/guide/how-it-works' },
    ],
  },
  {
    text: 'CLI',
    collapsed: false,
    items: [
      { text: 'Create a project', link: '/cli/create' },
      { text: 'Starters', link: '/cli/starters' },
    ],
  },
  {
    text: 'Tutorial',
    collapsed: false,
    items: [
      { text: 'Overview', link: '/tutorial/' },
      { text: 'A chat server', link: '/tutorial/chat' },
      { text: 'Logins and rooms', link: '/tutorial/rooms' },
      { text: 'A game loop', link: '/tutorial/game' },
      { text: 'A browser client', link: '/tutorial/browser' },
    ],
  },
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
      { text: 'Your own protocol', link: '/protocols/custom' },
      { text: 'Clients', link: '/protocols/clients' },
      { text: 'SmartFoxServer Pro', link: '/protocols/smartfox-pro' },
      { text: 'SmartFoxServer 2X', link: '/protocols/smartfox-2x' },
      { text: 'Photon', link: '/protocols/photon' },
      { text: 'Stores', link: '/protocols/stores' },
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
      { text: 'From Netty', link: '/migrating/netty' },
      { text: 'From Socket.IO', link: '/migrating/socketio' },
      { text: 'From ws', link: '/migrating/ws' },
      { text: 'From node:net', link: '/migrating/net' },
      { text: 'From SmartFoxServer 2X', link: '/migrating/smartfox-2x' },
      { text: 'From SmartFoxServer Pro', link: '/migrating/smartfox-pro' },
      { text: 'From Photon', link: '/migrating/photon' },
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
]
