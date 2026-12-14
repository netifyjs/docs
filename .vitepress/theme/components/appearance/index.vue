<script lang="ts" setup>
import { Moon, Sun } from 'lucide-vue-next'
import { useData } from 'vitepress'

/**
 * Site data, with the theme flag
 */
const site = useData()

/**
 * Flips between light and dark
 */
const flip = (): void => {
  site.isDark.value = !site.isDark.value
}
</script>

<template>
  <button
    type="button"
    class="appearance"
    aria-label="Switch between light and dark"
    @click="flip"
  >
    <Sun :size="17" :stroke-width="1.8" class="sun" />
    <Moon :size="17" :stroke-width="1.8" class="moon" />
  </button>
</template>

<style scoped>
.appearance {
  display: flex;
  width: 36px;
  height: 36px;
  align-items: center;
  justify-content: center;
  color: var(--nf-muted);
  transition: color 0.15s;
}

.appearance:hover {
  color: var(--nf-fg);
}

.appearance:focus-visible {
  outline: 1px solid var(--nf-fg);
  outline-offset: -2px;
}
</style>
