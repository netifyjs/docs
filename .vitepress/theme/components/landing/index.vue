<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

import Benchmarks from '#theme/components/benchmarks/index.vue'
import Closing from '#theme/components/closing/index.vue'
import Hero from '#theme/components/hero/index.vue'
import Netty from '#theme/components/netty/index.vue'
import Protocols from '#theme/components/protocols/index.vue'
import Tools from '#theme/components/tools/index.vue'
import { data } from '#theme/results/index.data'
import Why from '#theme/components/why/index.vue'
import Wire from '#theme/components/wire/index.vue'

/**
 * The landing page
 */
const root = ref<HTMLElement | null>(null)

/**
 * Fades sections in as they scroll into view
 */
const observer = ref<IntersectionObserver | null>(null)

onMounted((): void => {
  if (
    root.value === null ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    !('IntersectionObserver' in window)
  )
    return

  observer.value = new IntersectionObserver(
    (entries: IntersectionObserverEntry[]): void => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('in')
        observer.value?.unobserve(entry.target)
      }
    },
    {
      /**
       * Starts a little before the section is in
       */
      rootMargin: '0px 0px -12% 0px',
    },
  )

  for (const section of root.value.querySelectorAll<HTMLElement>('.section')) {
    if (section.getBoundingClientRect().top < window.innerHeight) continue
    section.classList.add('reveal')
    observer.value.observe(section)
  }
})

onBeforeUnmount((): void => {
  observer.value?.disconnect()
})
</script>

<template>
  <div ref="root" class="landing">
    <Hero />

    <div class="section">
      <Why />
    </div>
    <div class="section">
      <Protocols>
        <template #tcp><slot name="tcp" /></template>
        <template #udp><slot name="udp" /></template>
        <template #reliable><slot name="reliable" /></template>
        <template #websocket><slot name="websocket" /></template>
        <template #http><slot name="http" /></template>
      </Protocols>
    </div>
    <div class="section"><Wire /></div>
    <div class="section"><Tools /></div>
    <div class="section"><Netty /></div>
    <div v-if="Object.keys(data).length > 0" class="section">
      <Benchmarks />
    </div>
    <div class="section"><Closing /></div>
    <footer class="foot">
      <span>Released under the MIT licence.</span>
      <nav class="links" aria-label="Project">
        <a href="https://github.com/netifyjs/netify">GitHub</a>
        <a href="https://www.npmjs.com/package/@netifyjs/netify">npm</a>
        <a href="https://github.com/netifyjs/netify/releases">Releases</a>
      </nav>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  max-width: 1440px;
  margin: 0 clamp(12px, 2.8vw, 40px);
  border-right: 1px solid var(--nf-line-strong);
  border-left: 1px solid var(--nf-line-strong);
}

@media (min-width: 1520px) {
  .landing {
    margin: 0 auto;
  }
}

.section {
  padding: 96px clamp(16px, 2.2vw, 32px);
  border-top: 1px solid var(--nf-line-strong);
}

.foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  padding: 28px clamp(16px, 2.2vw, 32px);
  border-top: 1px solid var(--nf-line-strong);
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.links {
  display: flex;
  gap: 24px;
}

.links a {
  color: var(--nf-muted);
  text-decoration: none;
  transition: color 0.15s;
}

.links a:hover {
  color: var(--nf-fg);
}

.section.reveal {
  opacity: 0;
  transform: translateY(28px);
  transition:
    opacity 0.7s ease,
    transform 0.9s cubic-bezier(0.22, 1, 0.36, 1);
}

.section.reveal.in {
  opacity: 1;
  transform: none;
}
</style>
