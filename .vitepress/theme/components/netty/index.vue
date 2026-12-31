<script lang="ts" setup>
import { withBase } from 'vitepress'

import Intro from '#theme/components/intro/index.vue'
import Listing from '#theme/components/listing/index.vue'
import Panel from '#theme/components/panel/index.vue'
</script>

<template>
  <section class="netty">
    <Intro>
      <template #title>Netty’s model on Bun and Node.js</template>
      Channels, pipelines, handlers and codecs work the way they do in Netty,
      and most class names carry over. The
      <a :href="withBase('/migrating/netty')">migration guide</a> covers what's
      different.
    </Intro>

    <div class="pair">
      <Panel title="EchoServer.java">
        <Listing><slot name="java" /></Listing>
      </Panel>
      <Panel title="echo.ts">
        <Listing><slot name="netify" /></Listing>
      </Panel>
    </div>
  </section>
</template>

<style scoped>
.pair {
  --listing-size: 12.5px;

  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.pair :deep(.panel) {
  border: 0;
}

.pair :deep(.panel + .panel) {
  border-left: 1px solid var(--nf-line-strong);
}

@media (max-width: 860px) {
  .pair {
    grid-template-columns: minmax(0, 1fr);
  }

  .pair :deep(.panel + .panel) {
    border-top: 1px solid var(--nf-line-strong);
    border-left: 0;
  }
}
</style>
