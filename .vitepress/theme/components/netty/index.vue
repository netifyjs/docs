<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'

/**
 * What works differently, top to bottom then across
 */
const TOPICS: readonly string[] = [
  'Building blocks',
  'Threads',
  'Slow handlers',
  'Writes',
  'Buffers',
  'WebSocket',
  'Reliable UDP',
  'Scaling out',
]
</script>

<template>
  <section class="netty">
    <div class="side">
      <p class="label">Coming from Netty</p>
      <h2 class="title">The model you know, on Bun and Node.js</h2>
      <a class="more" :href="withBase('/migrating/netty')">
        What's different <ArrowRight :size="14" />
      </a>
    </div>
    <ol class="topics">
      <li v-for="(topic, index) in TOPICS" :key="topic">
        <span class="number">0{{ index + 1 }}</span
        >{{ topic }}
      </li>
    </ol>
  </section>
</template>

<style scoped>
.netty {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 40px 64px;
  padding: 48px 0;
  border-top: 1px solid var(--nf-line-strong);
  border-bottom: 1px solid var(--nf-line-strong);
}

.side {
  min-width: 0;
  flex: 1 1 340px;
}

.label {
  margin: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.title {
  margin: 18px 0 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: 32px;
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: -0.03em;
}

.more {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 24px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--nf-rule);
  color: var(--nf-fg);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  transition: border-color 0.15s;
}

.more:hover {
  border-color: var(--nf-fg);
}

.topics {
  display: grid;
  min-width: 0;
  flex: 1 1 480px;
  grid-auto-flow: column;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(4, auto);
  gap: 14px 40px;
  margin: 0;
  padding: 0;
  color: var(--nf-fg-soft);
  font-size: 15px;
  list-style: none;
}

.number {
  margin-right: 12px;
  color: var(--nf-dim);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}
</style>
