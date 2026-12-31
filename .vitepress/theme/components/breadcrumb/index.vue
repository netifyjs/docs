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
 * The innermost group holding a link, or null
 * @param items sidebar entries to search
 * @param path the page's path
 * @param parent the group the entries sit in
 */
const groupOf = (
  items: readonly DefaultTheme.SidebarItem[],
  path: string,
  parent: string | null,
): string | null => {
  for (const item of items) {
    if (item.link !== undefined && normalise(item.link) === path) return parent
    if (item.items === undefined) continue

    const found = groupOf(item.items, path, item.text ?? parent)
    if (found !== null) return found
  }

  return null
}

/**
 * A page's name in the sidebar, or null
 * @param items sidebar entries to search
 * @param path the page's path
 */
const labelOf = (
  items: readonly DefaultTheme.SidebarItem[],
  path: string,
): string | null => {
  for (const item of items) {
    if (item.link !== undefined && normalise(item.link) === path) {
      return item.text?.replace(/<span.*?<\/span>/, '') ?? null
    }

    const found = labelOf(item.items ?? [], path)
    if (found !== null) return found
  }

  return null
}

/**
 * Section, group and page name, in order
 */
const trail = computed<string[]>(() => {
  const path = normalise(
    `/${data.page.value.relativePath.replace(/\.md$/, '')}`,
  )
  const sidebar = data.theme.value.sidebar
  const items = Array.isArray(sidebar) ? sidebar : []
  const section = (data.theme.value.nav ?? []).find(
    (entry: DefaultTheme.NavItem): boolean =>
      'activeMatch' in entry &&
      entry.activeMatch !== undefined &&
      new RegExp(entry.activeMatch).test(path),
  )

  const steps = [
    section !== undefined && 'text' in section ? section.text : null,
    groupOf(items, path, null),
    labelOf(items, path) ?? data.page.value.title,
  ]
  return steps.filter(
    (step: string | null | undefined, index: number): step is string =>
      typeof step === 'string' &&
      step.length > 0 &&
      steps.indexOf(step) === index,
  )
})
</script>

<template>
  <nav v-if="trail.length > 1" class="breadcrumb" aria-label="Breadcrumb">
    <template v-for="(step, index) in trail" :key="step">
      <span v-if="index > 0" aria-hidden="true">/</span>
      <span :class="{ current: index === trail.length - 1 }">{{ step }}</span>
    </template>
  </nav>
</template>

<style scoped>
.breadcrumb {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--nf-dim);
  font-size: 13px;
  line-height: 20px;
}

.current {
  color: var(--nf-muted);
}
</style>
