<script lang="ts" setup>
import { type DefaultTheme, useData } from 'vitepress'
import { computed } from 'vue'

/**
 * The page and theme data
 */
const data = useData<DefaultTheme.Config>()

/**
 * A path without its trailing index or slash
 * @param link where it points
 */
const normalise = (link: string): string =>
  link.replace(/(^|\/)index$/, '$1').replace(/\/$/, '')

/**
 * Sidebar group the page sits in, or null
 */
const group = computed<string | null>(() => {
  const path = normalise(
    `/${data.page.value.relativePath.replace(/\.md$/, '')}`,
  )
  const sidebar = data.theme.value.sidebar
  const groups = Array.isArray(sidebar) ? sidebar : []

  for (const entry of groups) {
    const items = entry.items ?? []
    const found = items.some(
      (item: DefaultTheme.SidebarItem): boolean =>
        item.link !== undefined && normalise(item.link) === path,
    )
    if (found) return entry.text ?? null
  }

  return null
})
</script>

<template>
  <p v-if="group !== null" class="breadcrumb">{{ group }}</p>
</template>

<style scoped>
.breadcrumb {
  margin: 0 0 12px;
  color: var(--nf-muted);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
  letter-spacing: -0.01em;
}
</style>
