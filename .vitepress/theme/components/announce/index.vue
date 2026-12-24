<script lang="ts" setup>
import { ArrowRight, X } from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { computed, onMounted, ref } from 'vue'

import { data as release } from '#theme/release/index.data'
import { LatestRelease } from '#theme/utils/release/index'

/**
 * Major version the news is about
 */
const MAJOR = 2

/**
 * Latest version on npm, or null
 */
const version = LatestRelease.use(release.version)

/**
 * Whether the news is on npm yet
 */
const isOut = computed<boolean>(
  (): boolean => Number.parseInt(version.value ?? '0', 10) >= MAJOR,
)

/**
 * Whether the strip is showing
 */
const shown = ref<boolean>(true)

/**
 * Storage key for this version's dismissal
 */
const key = (): string => `netify:announce:${version.value ?? 'latest'}`

/**
 * Hides the strip until the next version
 */
const dismiss = (): void => {
  shown.value = false
  localStorage.setItem(key(), '1')
}

onMounted((): void => {
  if (localStorage.getItem(key()) === '1') shown.value = false
})
</script>

<template>
  <div v-if="shown && isOut" class="announce">
    <a class="link" :href="withBase('/migrating/v2')">
      <span class="chip">v{{ version }}</span>
      <span class="text">State sync, resume and an inspector</span>
      <span class="more">What changed <ArrowRight :size="12" /></span>
    </a>
    <button
      type="button"
      class="close"
      aria-label="Dismiss announcement"
      @click="dismiss"
    >
      <X :size="14" />
    </button>
  </div>
</template>

<style scoped>
.announce {
  position: relative;
  display: flex;
  overflow: hidden;
  height: 36px;
  align-items: center;
  justify-content: center;
  border-bottom: 1px solid var(--nf-line);
}

.link {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 14px;
  background: var(--nf-surface);
  color: var(--nf-fg-soft);
  font-size: 13px;
  line-height: 24px;
  text-decoration: none;
}

.chip {
  padding: 0 6px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-fg);
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  line-height: 18px;
}

.more {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--nf-faint);
  transition: color 0.15s;
}

.link:hover .more {
  color: var(--nf-fg);
}

.close {
  position: absolute;
  right: 12px;
  display: flex;
  width: 26px;
  height: 26px;
  align-items: center;
  justify-content: center;
  color: var(--nf-faint);
  transition: color 0.15s;
}

.close:hover {
  color: var(--nf-fg);
}

.link:focus-visible,
.close:focus-visible {
  outline: 1px solid var(--nf-fg);
  outline-offset: 2px;
}

@media (max-width: 640px) {
  .text {
    display: none;
  }
}
</style>
