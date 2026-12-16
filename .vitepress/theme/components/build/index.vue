<script lang="ts" setup>
import { withBase } from 'vitepress'

import Glyph from '#theme/components/glyph/index.vue'
import Intro from '#theme/components/intro/index.vue'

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
   * The picture above it
   */
  readonly kind: 'packets' | 'routing' | 'scaling'
}

/**
 * A tag under the cells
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
 * The three big cells
 */
const PARTS: readonly Part[] = [
  {
    title: 'Packets',
    text: 'Schemas, formats, custom formats and direct writes.',
    link: '/protocols/packets',
    kind: 'packets',
  },
  {
    title: 'Routing',
    text: 'Route by class or by field, with sessions and events.',
    link: '/protocols/custom#handling-packets',
    kind: 'routing',
  },
  {
    title: 'Scaling',
    text: 'Every core, shards, gateways and slow work, with the same handlers.',
    link: '/scaling/games',
    kind: 'scaling',
  },
]

/**
 * Tags under the cells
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
    <Intro label="Build">
      <template #title>Your own protocol, in TypeScript</template>
    </Intro>

    <ul class="parts">
      <li v-for="(part, index) in PARTS" :key="part.title" class="part">
        <a :href="withBase(part.link)">
          <span class="number">0{{ index + 1 }}</span>
          <div class="art"><Glyph :kind="part.kind" /></div>
          <h3 class="title">{{ part.title }}</h3>
          <p class="text">{{ part.text }}</p>
        </a>
      </li>
    </ul>

    <div class="tags">
      <span class="label">On every core</span>
      <a
        v-for="tag in TAGS"
        :key="tag.title"
        class="tag"
        :href="withBase(tag.link)"
        >{{ tag.title }}</a
      >
    </div>
  </section>
</template>

<style scoped>
.parts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1px;
  margin: 56px 0 0;
  padding: 0;
  border: 1px solid var(--nf-line-strong);
  background: var(--nf-line-strong);
  list-style: none;
}

.part {
  background: var(--nf-surface);
}

.part a {
  display: block;
  height: 100%;
  box-sizing: border-box;
  padding: 32px 28px;
  color: inherit;
  text-decoration: none;
}

.number {
  color: var(--nf-dim);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.art {
  display: flex;
  height: 132px;
  align-items: center;
  justify-content: center;
  margin: 20px -28px 0;
  padding: 0 28px;
  border-top: 1px solid var(--nf-line);
  border-bottom: 1px solid var(--nf-line);
  background-image: radial-gradient(
    circle at 1px 1px,
    var(--nf-line-strong) 1px,
    transparent 0
  );
  background-size: 14px 14px;
}

.title {
  margin: 28px 0 10px;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: 20px;
  font-weight: 500;
  letter-spacing: -0.015em;
}

.part a:hover .title {
  text-decoration: underline;
  text-underline-offset: 4px;
}

.text {
  margin: 0;
  color: var(--nf-muted);
  font-size: 15px;
  line-height: 1.6;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 20px;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.label {
  margin-right: 8px;
  color: var(--nf-dim);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.tag {
  padding: 7px 11px;
  border: 1px solid var(--nf-line-strong);
  color: var(--nf-muted);
  text-decoration: none;
  transition:
    border-color 0.15s,
    color 0.15s;
}

.tag:hover {
  border-color: var(--nf-faint);
  color: var(--nf-fg);
}
</style>
