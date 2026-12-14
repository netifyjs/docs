<script lang="ts" setup>
import { type DefaultTheme, useData } from 'vitepress'
import { computed, onMounted, ref } from 'vue'

/**
 * What the row needs from the page
 */
type MetaProps = {
  /**
   * Minutes it takes to read
   */
  readonly minutes: number
}

/**
 * The row's props
 */
const props = defineProps<MetaProps>()

/**
 * The page and theme data
 */
const data = useData<DefaultTheme.Config>()

/**
 * Day the page last changed, or null
 */
const updated = ref<string | null>(null)

/**
 * Where the page is edited, or null
 */
const edit = computed<string | null>(() => {
  const link = data.theme.value.editLink
  if (link === undefined) return null

  const pattern = link.pattern
  return typeof pattern === 'function'
    ? pattern(data.page.value)
    : pattern.replace(/:path/g, data.page.value.filePath)
})

onMounted((): void => {
  const at = data.page.value.lastUpdated
  if (at === undefined) return
  updated.value = new Intl.DateTimeFormat('en-GB', {
    /**
     * Day of the month
     */
    day: 'numeric',
    /**
     * Short month name
     */
    month: 'short',
    /**
     * Full year
     */
    year: 'numeric',
  }).format(new Date(at))
})
</script>

<template>
  <div class="meta">
    <span>{{ props.minutes }} min read</span>
    <template v-if="updated !== null">
      <span aria-hidden="true">·</span>
      <span>Updated {{ updated }}</span>
    </template>
    <template v-if="edit !== null">
      <span aria-hidden="true">·</span>
      <a :href="edit" target="_blank" rel="noreferrer">Edit on GitHub</a>
    </template>
  </div>
</template>

<style scoped>
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin: 20px 0 32px;
  padding-bottom: 28px;
  border-bottom: 1px solid var(--nf-line);
  color: var(--nf-dim);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  line-height: 18px;
}

.meta a {
  color: var(--nf-muted);
  font-weight: 400;
  text-decoration: none;
  transition: color 0.15s;
}

.meta a:hover {
  color: var(--nf-fg);
}
</style>
