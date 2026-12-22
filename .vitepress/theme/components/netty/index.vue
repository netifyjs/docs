<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'

import Intro from '#theme/components/intro/index.vue'
import Listing from '#theme/components/listing/index.vue'
import Strip from '#theme/components/strip/index.vue'

/**
 * A Netty topic and where the guide covers it
 */
type Topic = {
  /**
   * What the topic is called
   */
  readonly title: string
  /**
   * Page and section covering it
   */
  readonly link: string
}

/**
 * Netty topics the migration guide walks through
 */
const TOPICS: readonly Topic[] = [
  { title: 'Threads', link: '/migrating/netty#threads' },
  { title: 'Slow handlers', link: '/migrating/netty#async-work' },
  { title: 'Writes', link: '/migrating/netty#writes' },
  { title: 'Buffers', link: '/migrating/netty#buffers' },
]
</script>

<template>
  <section class="netty">
    <Intro>
      <template #title>The model you know, on Bun and Node.js</template>
      Channels, pipelines, handlers and codecs work the way they do in Netty,
      and most class names carry over.
      <a class="more" :href="withBase('/migrating/netty')">
        See what's different <ArrowRight :size="14" />
      </a>
    </Intro>

    <div class="pair">
      <div class="side">
        <p class="bar">Netty <span>Java</span></p>
        <Listing><slot name="java" /></Listing>
      </div>
      <div class="side">
        <p class="bar">Netify <span>TypeScript</span></p>
        <Listing><slot name="netify" /></Listing>
      </div>
    </div>
    <Strip :links="TOPICS" />
  </section>
</template>

<style scoped>
.more {
  display: flex;
  width: fit-content;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  color: var(--nf-fg);
  font-size: 15px;
  font-weight: 500;
  text-decoration: none;
}

.more:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}

.pair {
  --listing-size: 12.5px;

  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 56px;
  border: 1px solid var(--nf-line-strong);
}

.side + .side {
  border-left: 1px solid var(--nf-line-strong);
}

.bar {
  display: flex;
  height: 44px;
  align-items: center;
  justify-content: space-between;
  margin: 0;
  padding: 0 24px;
  border-bottom: 1px solid var(--nf-line-strong);
  color: var(--nf-fg);
  font-size: 14px;
  font-weight: 500;
}

.bar span {
  color: var(--nf-faint);
  font-weight: 400;
}

@media (max-width: 860px) {
  .bar {
    padding: 0 20px;
  }

  .pair {
    grid-template-columns: minmax(0, 1fr);
  }

  .side + .side {
    border-top: 1px solid var(--nf-line-strong);
    border-left: 0;
  }
}
</style>
