<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

import Announce from '#theme/components/announce/index.vue'
import Benchmarks from '#theme/components/benchmarks/index.vue'
import Build from '#theme/components/build/index.vue'
import Closing from '#theme/components/closing/index.vue'
import Colophon from '#theme/components/colophon/index.vue'
import Hero from '#theme/components/hero/index.vue'
import Navbar from '#theme/components/navbar/index.vue'
import Netty from '#theme/components/netty/index.vue'
import Protocols from '#theme/components/protocols/index.vue'
import Runtimes from '#theme/components/runtimes/index.vue'
import { data } from '#theme/results/index.data'

/**
 * Whether there are benchmark results to show
 */
const measured = Object.keys(data).length > 0

/**
 * The landing page
 */
const root = ref<HTMLElement | null>(null)

/**
 * Fades sections in as they scroll into view
 */
const reveals = ref<IntersectionObserver | null>(null)

onMounted((): void => {
  if (root.value === null) return

  const sections = [...root.value.querySelectorAll<HTMLElement>('.section')]

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  reveals.value = new IntersectionObserver(
    (entries: IntersectionObserverEntry[]): void => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('in')
        reveals.value?.unobserve(entry.target)
      }
    },
    {
      /**
       * Starts a little before the section is in
       */
      rootMargin: '0px 0px -12% 0px',
    },
  )

  for (const section of sections) {
    if (section.getBoundingClientRect().top < window.innerHeight) continue
    section.classList.add('reveal')
    reveals.value.observe(section)
  }
})

onBeforeUnmount((): void => {
  reveals.value?.disconnect()
})
</script>

<template>
  <div ref="root" class="landing">
    <Announce />
    <Navbar />
    <Hero />

    <main class="main">
      <div class="section runtimes"><Runtimes /></div>
      <div class="section protocols">
        <Protocols>
          <template #tcp><slot name="tcp" /></template>
          <template #udp><slot name="udp" /></template>
          <template #reliable><slot name="reliable" /></template>
          <template #websocket><slot name="websocket" /></template>
          <template #http><slot name="http" /></template>
        </Protocols>
      </div>
      <div class="section"><Build /></div>
      <div v-if="measured" id="benchmarks" class="section">
        <Benchmarks />
      </div>
      <div class="section"><Netty /></div>
      <div class="section closing"><Closing /></div>
    </main>

    <Colophon />
  </div>
</template>

<style scoped>
.main {
  max-width: 1200px;
  box-sizing: border-box;
  margin: 0 auto;
  border-right: 1px solid var(--nf-line);
  border-left: 1px solid var(--nf-line);
  counter-reset: section;
}

.section {
  position: relative;
  padding: 96px 32px;
  border-top: 1px solid var(--nf-line);
  counter-increment: section;
  scroll-margin-top: 60px;
}

.section:first-child {
  border-top: 0;
}

.section::before,
.section::after {
  position: absolute;
  top: -5px;
  width: 9px;
  height: 9px;
  background:
    linear-gradient(var(--nf-faint), var(--nf-faint)) center / 9px 1px no-repeat,
    linear-gradient(var(--nf-faint), var(--nf-faint)) center / 1px 9px no-repeat;
  content: '';
  pointer-events: none;
}

.section::before {
  left: -5px;
}

.section::after {
  right: -5px;
}

.section.closing {
  padding: 0;
}

.section.reveal > * {
  opacity: 0;
  transform: translateY(20px);
  transition:
    opacity 0.6s ease,
    transform 0.8s cubic-bezier(0.22, 1, 0.36, 1);
}

.section.reveal.in > * {
  opacity: 1;
  transform: none;
}

@media (max-width: 640px) {
  .main {
    border: 0;
  }

  .section {
    padding: 80px 20px;
  }

  .section::before,
  .section::after {
    display: none;
  }
}
</style>
