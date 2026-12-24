<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'

import Intro from '#theme/components/intro/index.vue'
import Strip from '#theme/components/strip/index.vue'

/**
 * A part of the inspector's page
 */
type Topic = {
  /**
   * What it covers
   */
  readonly title: string
  /**
   * Page and section about it
   */
  readonly link: string
}

/**
 * Links under the picture
 */
const TOPICS: readonly Topic[] = [
  {
    title: 'Connections',
    link: '/production/inspector#look-at-one-connection',
  },
  { title: 'Problems', link: '/production/inspector#problems' },
  {
    title: 'Clusters and shards',
    link: '/production/inspector#clusters-and-shards',
  },
  {
    title: 'Your own names',
    link: '/production/inspector#name-your-connections',
  },
]

/**
 * What the picture shows
 */
const caption =
  'The inspector listing TCP, WebSocket and UDP connections, with the handlers and packets of one of them'
</script>

<template>
  <section class="inspector">
    <Intro>
      <template #title>See what your server is doing</template>
      Start it through the inspector to watch every connection, packet and world
      live. Your code stays the same.
    </Intro>

    <div class="frame">
      <div class="bar">
        <span class="command"
          ><span class="prompt">$</span> bunx @netifyjs/inspector
          ./src/main.ts</span
        >
        <a class="guide" :href="withBase('/production/inspector')">
          Inspector <ArrowRight class="arrow" :size="14" />
        </a>
      </div>
      <img
        class="shot night"
        :src="withBase('/inspector/dark.png')"
        :alt="caption"
        width="2560"
        height="1600"
        loading="lazy"
      />
      <img
        class="shot day"
        :src="withBase('/inspector/light.png')"
        :alt="caption"
        width="2560"
        height="1600"
        loading="lazy"
      />
    </div>
    <Strip :links="TOPICS" />
  </section>
</template>

<style scoped>
.frame {
  margin-top: 56px;
  border: 1px solid var(--nf-line-strong);
}

.bar {
  display: flex;
  height: 44px;
  align-items: center;
  gap: 16px;
  padding: 0 24px;
  border-bottom: 1px solid var(--nf-line-strong);
  color: var(--nf-fg);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
}

.command {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prompt {
  color: var(--nf-faint);
}

.guide {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  color: var(--nf-fg);
  font-family: var(--vp-font-family-base);
  font-weight: 500;
  text-decoration: none;
}

.arrow {
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.guide:hover .arrow {
  transform: translateX(3px);
}

.shot {
  display: block;
  width: 100%;
  height: auto;
}

.night,
.dark .day {
  display: none;
}

.dark .night {
  display: block;
}

@media (max-width: 860px) {
  .bar {
    padding: 0 20px;
  }

  .shot {
    height: 440px;
    object-fit: cover;
    object-position: left top;
  }
}
</style>
