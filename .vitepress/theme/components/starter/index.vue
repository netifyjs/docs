<script lang="ts" setup>
import Intro from '#theme/components/intro/index.vue'
import Listing from '#theme/components/listing/index.vue'
import Panel from '#theme/components/panel/index.vue'
</script>

<template>
  <section class="starter">
    <Intro>
      <template #title>A chat room in one file</template>
      Everyone who connects joins the room, and each message goes to all of
      them. It runs on Bun and Node.js as it is.
    </Intro>
    <Panel title="chat.ts" link="/transports/websocket" guide="WebSocket guide">
      <Listing><slot /></Listing>
    </Panel>
  </section>
</template>

<style scoped>
.starter {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
  align-items: center;
  gap: 32px 72px;
}

@media (max-width: 860px) {
  .starter {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
