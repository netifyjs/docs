<script lang="ts" setup>
import Action from '#theme/components/action/index.vue'
import Intro from '#theme/components/intro/index.vue'
import Ring from '#theme/components/ring/index.vue'
import { type Circle } from '#theme/types/circle/index'

/**
 * Puts the ring in the bottom right corner
 * @param width page width
 * @param height height of the section
 */
const place = (width: number, height: number): Circle => {
  const radius =
    width < 640 ? width * 0.4 : Math.min(width * 0.38, height * 0.84)
  return {
    x: width * 1.02,
    y: height * 1.04,
    radius,
    spread: radius * 0.2,
  }
}
</script>

<template>
  <section class="closing">
    <Ring :place="place" />
    <div class="inner">
      <Intro>
        <template #title>Write your first server</template>
        The guide starts with an echo server and ends with a small chat room.
      </Intro>
      <div class="actions">
        <Action link="/guide/first-server" primary>Start the guide</Action>
        <Action link="/tutorial/">Build a game server</Action>
      </div>
    </div>
  </section>
</template>

<style scoped>
.closing {
  position: relative;
  overflow: hidden;
  isolation: isolate;
}

.inner {
  max-width: 1200px;
  box-sizing: border-box;
  margin: 0 auto;
  padding: 128px 32px;
}

.inner :deep(.intro) {
  display: block;
  padding: 0;
  border: 0;
}

.inner :deep(.text) {
  margin-top: 16px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 32px;
}

@media (max-width: 640px) {
  .closing {
    margin-top: 56px;
  }

  .inner {
    padding: 72px 20px 220px;
  }
}
</style>
