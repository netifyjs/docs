<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

import Announce from '#theme/components/announce/index.vue'
import Benchmarks from '#theme/components/benchmarks/index.vue'
import Build from '#theme/components/build/index.vue'
import Closing from '#theme/components/closing/index.vue'
import Colophon from '#theme/components/colophon/index.vue'
import Game from '#theme/components/game/index.vue'
import Hero from '#theme/components/hero/index.vue'
import Inspector from '#theme/components/inspector/index.vue'
import Navbar from '#theme/components/navbar/index.vue'
import Netty from '#theme/components/netty/index.vue'
import Protocols from '#theme/components/protocols/index.vue'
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
      <div class="section"><Build /></div>
      <div class="section">
        <Game>
          <template #packets><slot name="packets" /></template>
          <template #server><slot name="server" /></template>
          <template #world><slot name="world" /></template>
          <template #client><slot name="client" /></template>
          <template #resume><slot name="resume" /></template>
        </Game>
      </div>
      <div class="section"><Inspector /></div>
      <div class="section">
        <Protocols>
          <template #tcp><slot name="tcp" /></template>
          <template #udp><slot name="udp" /></template>
          <template #reliable><slot name="reliable" /></template>
          <template #websocket><slot name="websocket" /></template>
          <template #http><slot name="http" /></template>
        </Protocols>
      </div>
      <div class="section">
        <Netty>
          <template #java><slot name="java" /></template>
          <template #netify><slot name="netify" /></template>
        </Netty>
      </div>
      <div v-if="measured" id="benchmarks" class="section">
        <Benchmarks />
      </div>
      <div class="section"><Closing /></div>
    </main>

    <Colophon />
  </div>
</template>

<style scoped>
.section {
  max-width: 1200px;
  box-sizing: border-box;
  margin: 0 auto;
  padding: 144px 32px;
  scroll-margin-top: 0;
}

.section + .section {
  padding-top: 0;
}

.section:last-child {
  padding-top: 24px;
  padding-bottom: 136px;
}

.section.reveal :deep(> section > *) {
  opacity: 0;
  transform: translateY(8px);
}

.section.reveal.in :deep(> section > *) {
  opacity: 1;
  transform: none;
  transition:
    opacity 0.6s ease-out,
    transform 0.7s cubic-bezier(0.22, 1, 0.36, 1);
}

.section.reveal.in :deep(> section > :nth-child(2)) {
  transition-delay: 0.08s;
}

.section.reveal.in :deep(> section > :nth-child(n + 3)) {
  transition-delay: 0.16s;
}

@media (max-width: 640px) {
  .section {
    padding: 80px 20px;
  }
}
</style>
