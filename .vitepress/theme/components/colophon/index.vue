<script lang="ts" setup>
import { withBase } from 'vitepress'

import Mark from '#theme/components/mark/index.vue'

/**
 * One footer link
 */
type Link = {
  /**
   * What it says
   */
  readonly text: string
  /**
   * Where it goes
   */
  readonly link: string
}

/**
 * A column of links
 */
type Column = {
  /**
   * What the links share
   */
  readonly title: string
  /**
   * Its links
   */
  readonly links: readonly Link[]
}

/**
 * Every column, left to right
 */
const COLUMNS: readonly Column[] = [
  {
    title: 'Learn',
    links: [
      { text: 'Introduction', link: '/guide/introduction' },
      { text: 'Your first server', link: '/guide/first-server' },
      { text: 'Tutorial', link: '/tutorial/' },
      { text: 'Inspector', link: '/production/inspector' },
      { text: 'Reference', link: '/reference/api' },
    ],
  },
  {
    title: 'Transports',
    links: [
      { text: 'TCP', link: '/transports/tcp' },
      { text: 'UDP', link: '/transports/udp' },
      { text: 'Reliable UDP', link: '/transports/reliable' },
      { text: 'WebSocket', link: '/transports/websocket' },
      { text: 'HTTP', link: '/transports/http' },
    ],
  },
  {
    title: 'Coming from',
    links: [
      { text: 'Netty', link: '/migrating/netty' },
      { text: 'Socket.IO', link: '/migrating/socketio' },
      { text: 'ws', link: '/migrating/ws' },
      { text: 'node:net', link: '/migrating/net' },
    ],
  },
  {
    title: 'Project',
    links: [
      { text: 'GitHub', link: 'https://github.com/netifyjs/netify' },
      {
        text: 'npm',
        link: 'https://www.npmjs.com/package/@netifyjs/netify',
      },
      {
        text: 'Releases',
        link: 'https://github.com/netifyjs/netify/releases',
      },
      { text: 'FAQ', link: '/help/faq' },
    ],
  },
]

/**
 * Full address for a link
 * @param link page path or outside address
 */
const href = (link: string): string =>
  link.startsWith('http') ? link : withBase(link)
</script>

<template>
  <footer class="colophon">
    <div class="inner">
      <div class="brand">
        <p class="name"><Mark /> Netify</p>
        <p class="licence">Released under the MIT licence.</p>
      </div>
      <nav
        v-for="column in COLUMNS"
        :key="column.title"
        :aria-label="column.title"
      >
        <p class="heading">{{ column.title }}</p>
        <ul class="links">
          <li v-for="entry in column.links" :key="entry.text">
            <a :href="href(entry.link)">{{ entry.text }}</a>
          </li>
        </ul>
      </nav>
    </div>
  </footer>
</template>

<style scoped>
.colophon {
  border-top: 1px solid var(--nf-line);
}

.inner {
  display: grid;
  max-width: 1200px;
  box-sizing: border-box;
  grid-template-columns: minmax(0, 2fr) repeat(4, minmax(0, 1fr));
  gap: 40px 24px;
  margin: 0 auto;
  padding: 64px 32px 72px;
  font-size: 14px;
  line-height: 20px;
}

.name {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0;
  color: var(--nf-fg);
  font-size: 15px;
  font-weight: 600;
}

.licence {
  margin: 12px 0 0;
  color: var(--nf-faint);
}

.heading {
  margin: 0;
  color: var(--nf-fg);
  font-weight: 500;
}

.links {
  display: grid;
  gap: 10px;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}

.links a {
  color: var(--nf-faint);
  text-decoration: none;
  transition: color 0.15s;
}

.links a:hover {
  color: var(--nf-fg);
}

@media (max-width: 860px) {
  .inner {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 48px 20px 56px;
  }

  .brand {
    grid-column: 1 / -1;
  }
}
</style>
