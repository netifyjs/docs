<script lang="ts" setup>
import Benchmarks from '#theme/components/benchmarks/index.vue'
import Build from '#theme/components/build/index.vue'
import Closing from '#theme/components/closing/index.vue'
import Colophon from '#theme/components/colophon/index.vue'
import Game from '#theme/components/game/index.vue'
import Hero from '#theme/components/hero/index.vue'
import Inspector from '#theme/components/inspector/index.vue'
import Netty from '#theme/components/netty/index.vue'
import Protocols from '#theme/components/protocols/index.vue'
import Starter from '#theme/components/starter/index.vue'
import { data } from '#theme/results/index.data'

/**
 * Whether there are benchmark results to show
 */
const measured = Object.keys(data).length > 0
</script>

<template>
  <div class="landing">
    <Hero />

    <main>
      <div class="section">
        <Starter>
          <template #server><slot name="server-file" /></template>
          <template #client><slot name="client-file" /></template>
        </Starter>
      </div>
      <div class="section"><Build /></div>
      <div class="section"><Inspector /></div>
      <div class="section">
        <Game>
          <template #packets><slot name="packets" /></template>
          <template #server><slot name="server" /></template>
          <template #world><slot name="world" /></template>
          <template #client><slot name="client" /></template>
          <template #resume><slot name="resume" /></template>
        </Game>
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
      <div class="section">
        <Netty>
          <template #java><slot name="java" /></template>
          <template #netify><slot name="netify" /></template>
        </Netty>
      </div>
      <div v-if="measured" id="benchmarks" class="section">
        <Benchmarks />
      </div>
      <Closing />
    </main>

    <Colophon />
  </div>
</template>

<style scoped>
.landing {
  --gutter: 32px;
}

.section {
  max-width: 1200px;
  box-sizing: border-box;
  margin: 0 auto;
  border: 1px solid var(--nf-line-strong);
  border-top: 0;
}

.section:first-child {
  border-top: 1px solid var(--nf-line-strong);
}

@media (max-width: 1240px) {
  .section {
    border-right: 0;
    border-left: 0;
  }
}

@media (max-width: 640px) {
  .landing {
    --gutter: 20px;
  }
}
</style>
