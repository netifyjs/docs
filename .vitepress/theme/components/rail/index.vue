<script lang="ts" setup>
import { useRoute } from 'vitepress'
import { ref, watch } from 'vue'

import Marker from '#theme/components/marker/index.vue'
import { Spot } from '#theme/utils/spot/index'

/**
 * The current route
 */
const route = useRoute()

/**
 * Sits inside the sidebar so its list can be found
 */
const root = ref<HTMLElement | null>(null)

/**
 * Where the open page's link sits
 */
const spot = Spot.follow(
  (): HTMLElement | null => root.value?.closest<HTMLElement>('.nav') ?? null,
  '.VPSidebarItem.is-active > .item > .link',
)

/**
 * The open page's box, or null
 */
const box = spot.box

watch(
  (): string => route.path,
  (): void => {
    requestAnimationFrame((): void => {
      void spot.refresh()
    })
  },
)
</script>

<template>
  <div ref="root" class="rail" aria-hidden="true">
    <Marker class="current" :box="box" />
  </div>
</template>

<style scoped>
.current {
  z-index: 0;
  margin-left: -1px;
  border-left: 1px solid var(--nf-fg);
}
</style>
