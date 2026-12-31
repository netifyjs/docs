<script lang="ts" setup>
import { withBase } from 'vitepress'

/**
 * What goes over the code
 */
type PanelProps = {
  /**
   * File name or language
   */
  readonly title: string
  /**
   * Page about it
   */
  readonly link?: string
  /**
   * Text of the link
   */
  readonly guide?: string
}

/**
 * Settings from the parent
 */
const props = withDefaults(defineProps<PanelProps>(), {
  /**
   * No link
   */
  link: '',
  /**
   * No text
   */
  guide: '',
})
</script>

<template>
  <div class="panel">
    <div class="bar">
      <span class="file">{{ props.title }}</span>
      <a v-if="props.link !== ''" class="guide" :href="withBase(props.link)">
        {{ props.guide }}
      </a>
    </div>
    <slot />
  </div>
</template>

<style scoped>
.panel {
  min-width: 0;
  border: 1px solid var(--nf-line-strong);
  background: var(--nf-sunken);
}

.bar {
  display: flex;
  height: 40px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 var(--gutter, 20px);
  border-bottom: 1px solid var(--nf-line-strong);
}

.file {
  overflow: hidden;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.guide {
  flex: none;
  color: var(--nf-muted);
  font-size: 13px;
  text-decoration: none;
}

.guide:hover {
  color: var(--nf-fg);
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
