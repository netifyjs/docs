<script lang="ts" setup>
import { withBase } from 'vitepress'

import Intro from '#theme/components/intro/index.vue'
import Panel from '#theme/components/panel/index.vue'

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

    <Panel
      class="frame"
      title="bunx @netifyjs/inspector ./src/main.ts"
      link="/production/inspector"
      guide="Inspector"
    >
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
    </Panel>
  </section>
</template>

<style scoped>
.frame {
  margin-top: 40px;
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
  .shot {
    height: 440px;
    object-fit: cover;
    object-position: left top;
  }
}
</style>
