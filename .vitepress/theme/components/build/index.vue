<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { type Component } from 'vue'

import Intro from '#theme/components/intro/index.vue'
import Cores from '#theme/components/motion/cores/index.vue'
import Routes from '#theme/components/motion/routes/index.vue'
import Signal from '#theme/components/motion/signal/index.vue'
import Strip from '#theme/components/strip/index.vue'

/**
 * A link with a short name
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
   * The page about it
   */
  readonly link: string
  /**
   * The drawing above it
   */
  readonly art?: Component
}

/**
 * A link under the cells
 */
type Tag = {
  /**
   * Its name
   */
  readonly title: string
  /**
   * The page about it
   */
  readonly link: string
}

/**
 * What comes in the box
 */
const PARTS: readonly Part[] = [
  {
    title: 'Packets',
    text: 'Describe a packet once. It gets checked, encoded and sent to the right handler on both ends.',
    link: '/protocols/packets',
    art: Signal,
  },
  {
    title: 'Handlers',
    text: 'Plain classes with one method per packet, plus sessions, rooms and middleware.',
    link: '/protocols/custom#handling-packets',
    art: Routes,
  },
  {
    title: 'Scaling',
    text: 'Run on every core, or split a world over shards on several machines.',
    link: '/scaling/games',
    art: Cores,
  },
  {
    title: 'State sync',
    text: 'Change an entity on the server and each player gets only what changed near them.',
    link: '/protocols/entities',
  },
  {
    title: 'Resume',
    text: 'Players who drop come back to the same session and get the packets they missed.',
    link: '/protocols/resume',
  },
  {
    title: 'Movement',
    text: 'Smooth other players, predict your own and rewind the world for hit checks.',
    link: '/protocols/movement',
  },
]

/**
 * Links under the cells
 */
const TAGS: readonly Tag[] = [
  {
    title: 'Pooled buffers',
    link: '/guide/bytebuf#pooled-frames',
  },
  { title: 'Bit packing', link: '/guide/bytebuf#packing-bits' },
  { title: 'Flush batching', link: '/scaling/tuning' },
  { title: 'Rate limits', link: '/scaling/safety#rate-limits' },
  {
    title: 'Overload shedding',
    link: '/scaling/safety#overload-shedding',
  },
  {
    title: 'Connection pools',
    link: '/guide/clients#connection-pools',
  },
  { title: 'Metrics', link: '/scaling/metrics' },
  { title: 'Broadcasts', link: '/scaling/safety#slow-consumers' },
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
      <li v-for="part in PARTS" :key="part.title" class="part">
        <a class="about" :href="withBase(part.link)">
          <component :is="part.art" v-if="part.art" class="art" />
          <h3 class="title">
            {{ part.title }} <ArrowRight class="arrow" :size="16" />
          </h3>
          <p class="text">{{ part.text }}</p>
        </a>
      </li>
    </ul>

    <Strip :links="TAGS" />
  </section>
</template>

<style scoped>
.parts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1px;
  margin: 56px 0 0;
  padding: 0;
  border: 1px solid var(--nf-line-strong);
  background: var(--nf-line-strong);
  list-style: none;
}

.part {
  min-width: 0;
  background: var(--nf-surface);
  transition: background-color 0.25s;
}

.part:hover {
  background: var(--nf-raised);
}

.about {
  display: block;
  height: 100%;
  box-sizing: border-box;
  padding: 28px 24px 32px;
  color: inherit;
  text-decoration: none;
}

.art {
  display: block;
  width: 100%;
  max-width: 360px;
  height: auto;
  margin: 0 auto 28px;
}

.title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 8px;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: 20px;
  font-weight: 500;
  letter-spacing: -0.025em;
}

.text {
  margin: 0;
  color: var(--nf-muted);
  font-size: 15px;
  line-height: 1.6;
}

.arrow {
  flex: none;
  color: var(--nf-fg);
  opacity: 0;
  transform: translateX(-6px);
  transition:
    opacity 0.2s,
    transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

a:hover .arrow,
a:focus-visible .arrow {
  opacity: 1;
  transform: none;
}

a:focus-visible {
  outline-offset: -2px;
}

@media (max-width: 860px) {
  .parts {
    grid-template-columns: minmax(0, 1fr);
  }

  .about {
    padding: 18px 20px 24px;
  }
}
</style>
