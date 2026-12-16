<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'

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
  { title: 'Building blocks', link: '/migrating/netty#names' },
  { title: 'Threads', link: '/migrating/netty#threads' },
  { title: 'Slow handlers', link: '/migrating/netty#async-work' },
  { title: 'Writes', link: '/migrating/netty#writes' },
  { title: 'Buffers', link: '/migrating/netty#buffers' },
  { title: 'WebSocket', link: '/migrating/netty#beyond-netty' },
  { title: 'Reliable UDP', link: '/migrating/netty#beyond-netty' },
  { title: 'Scaling out', link: '/migrating/netty#beyond-netty' },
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
      <li v-for="(topic, index) in TOPICS" :key="topic.title">
        <a class="topic" :href="withBase(topic.link)">
          <span class="number">0{{ index + 1 }}</span>
          <span class="name">{{ topic.title }}</span>
          <ArrowRight class="arrow" :size="14" />
        </a>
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

.label::before {
  margin-right: 12px;
  padding: 3px 6px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-fg);
  content: counter(section, decimal-leading-zero);
  letter-spacing: 0.04em;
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
  flex: 1 1 560px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1px;
  margin: 0;
  padding: 0;
  border: 1px solid var(--nf-line-strong);
  background: var(--nf-line-strong);
  list-style: none;
}

.topic {
  display: flex;
  height: 100%;
  box-sizing: border-box;
  align-items: center;
  gap: 14px;
  padding: 18px 20px;
  background: var(--nf-surface);
  color: var(--nf-fg-soft);
  font-size: 15px;
  text-decoration: none;
  transition:
    background 0.15s,
    color 0.15s;
}

.topic:hover {
  background: var(--nf-raised);
  color: var(--nf-fg);
}

.number {
  color: var(--nf-dim);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.name {
  flex: 1;
}

.arrow {
  color: var(--nf-dim);
  opacity: 0;
  transform: translateX(-4px);
  transition:
    opacity 0.15s,
    transform 0.15s;
}

.topic:hover .arrow {
  color: var(--nf-fg);
  opacity: 1;
  transform: none;
}

@media (max-width: 640px) {
  .topics {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
