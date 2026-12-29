<script lang="ts" setup>
import { X } from 'lucide-vue-next'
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
    <p class="text">
      Netify 2 is out.
      <a class="link" :href="withBase('/migrating/v2')">See what changed</a>
    </p>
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

.text {
  overflow: hidden;
  margin: 0;
  padding: 0 48px 0 20px;
  color: var(--nf-muted);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.link {
  margin-left: 6px;
  color: var(--nf-fg);
  text-decoration: underline;
  text-decoration-color: var(--nf-rule);
  text-underline-offset: 3px;
}

.link:hover {
  text-decoration-color: var(--nf-fg);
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
  .announce {
    justify-content: flex-start;
  }
}
</style>
