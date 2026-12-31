<script lang="ts" setup>
import { withBase } from 'vitepress'

import Intro from '#theme/components/intro/index.vue'

/**
 * Something Netify comes with
 */
type Part = {
  /**
   * Its name
   */
  readonly title: string
  /**
   * A line about it
   */
  readonly text: string
  /**
   * What it looks like in code
   */
  readonly code: string
  /**
   * The page about it
   */
  readonly link: string
}

/**
 * The main parts
 */
const PARTS: readonly Part[] = [
  {
    title: 'Packets',
    text: 'Describe a packet once. It gets checked, encoded and sent to the right handler on both ends.',
    code: 'text: Field.string({ max: 200 })',
    link: '/protocols/packets',
  },
  {
    title: 'Handlers',
    text: 'Plain classes with one method per packet, plus sessions, rooms and middleware.',
    code: '@on<Chat>(Chat)',
    link: '/protocols/custom#handling-packets',
  },
  {
    title: 'State sync',
    text: 'Change an entity on the server and each player gets only what changed near them.',
    code: 'world.watch(session, { near, range: 200 })',
    link: '/protocols/entities',
  },
  {
    title: 'Movement',
    text: 'Smooth other players, predict your own and rewind the world for hit checks.',
    code: 'EntityPredictor.of(client, { … })',
    link: '/protocols/movement',
  },
  {
    title: 'Resume',
    text: 'Players who drop come back to the same session and get the packets they missed.',
    code: 'protocol.resumable({ timeout: 30_000 })',
    link: '/protocols/resume',
  },
  {
    title: 'Scaling',
    text: 'Run on every core, or split a world over shards on several machines.',
    code: 'new ShardMap({ count: 4, port: 7000 })',
    link: '/scaling/games',
  },
]
</script>

<template>
  <section class="build">
    <Intro>
      <template #title>What you get</template>
      Everything between the socket and your game or app. Use the parts you
      need.
    </Intro>

    <ul class="parts">
      <li v-for="part in PARTS" :key="part.title">
        <a class="part" :href="withBase(part.link)">
          <h3 class="title">{{ part.title }}</h3>
          <p class="text">{{ part.text }}</p>
          <code class="code">{{ part.code }}</code>
        </a>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.parts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1px;
  margin: 0;
  padding: 0;
  background: var(--nf-line-strong);
  list-style: none;
}

.part {
  display: flex;
  height: 100%;
  box-sizing: border-box;
  flex-direction: column;
  padding: 32px var(--gutter, 0) 36px;
  background: var(--nf-surface);
  color: inherit;
  text-decoration: none;
}

.part:hover {
  background: var(--nf-sunken-strong);
}

.title {
  margin: 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: 18px;
  font-weight: 500;
  line-height: 1.4;
  letter-spacing: -0.02em;
}

.text {
  margin: 8px 0 28px;
  color: var(--nf-muted);
  font-size: 15px;
  line-height: 1.6;
  text-wrap: pretty;
}

.code {
  overflow: hidden;
  margin-top: auto;
  color: var(--nf-fg-soft);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 960px) {
  .parts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .parts {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
