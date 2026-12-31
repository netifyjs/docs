<script lang="ts" setup>
import Intro from '#theme/components/intro/index.vue'
import Playground from '#theme/components/playground/index.vue'
</script>

<template>
  <section class="starter">
    <Intro>
      <template #title>A chat server you can run here</template>
      Press Run and type in either client. The server and both clients run on
      Node.js in this tab, talking over TCP.
    </Intro>
    <Playground class="try" sample="home" wide>
      <template #server><slot name="server" /></template>
      <template #client><slot name="client" /></template>
    </Playground>
  </section>
</template>

<style scoped>
.try {
  margin: 0;
  border: 0;
}
</style>
