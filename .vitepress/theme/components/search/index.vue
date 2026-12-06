<script lang="ts" setup>
import { Search } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'

/**
 * Key hint shown on the right
 */
const hint = ref<string>('Ctrl K')

/**
 * Opens the local search box
 */
const open = (): void => {
  window.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, metaKey: true }),
  )
}

onMounted((): void => {
  if (/Mac|iPhone|iPad/.test(navigator.userAgent)) hint.value = '⌘K'
})
</script>

<template>
  <div class="search">
    <button type="button" class="button" aria-label="Search" @click="open">
      <Search :size="15" class="icon" />
      <span class="label">Search</span>
      <kbd class="keys">{{ hint }}</kbd>
    </button>
  </div>
</template>

<style scoped>
.search {
  position: sticky;
  z-index: 2;
  top: 0;
  display: none;
  margin: 0 0 8px;
  padding: 20px 0 16px;
  background: var(--vp-sidebar-bg-color);
}

@media (min-width: 960px) {
  .search {
    display: block;
  }
}

.button {
  display: flex;
  width: 100%;
  height: 36px;
  align-items: center;
  gap: 8px;
  padding: 0 8px 0 10px;
  border: 1px solid var(--nf-line-strong);
  color: var(--nf-muted);
  font-size: 14px;
  transition:
    border-color 0.15s,
    color 0.15s;
}

.button:hover {
  border-color: var(--nf-faint);
  color: var(--nf-fg);
}

.label {
  flex: 1;
  text-align: left;
}

.keys {
  padding: 1px 5px;
  border: 1px solid var(--nf-line);
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
}
</style>
