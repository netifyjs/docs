<script lang="ts" setup>
import { withBase } from 'vitepress'

/**
 * Where the button goes
 */
type ActionProps = {
  /**
   * Page path or outside address
   */
  readonly link: string
  /**
   * Whether it's filled in
   */
  readonly primary?: boolean
}

/**
 * Settings from the parent
 */
const props = withDefaults(defineProps<ActionProps>(), {
  /**
   * Outlined
   */
  primary: false,
})
</script>

<template>
  <a
    class="action"
    :class="{ primary: props.primary }"
    :href="props.link.startsWith('http') ? props.link : withBase(props.link)"
  >
    <slot />
  </a>
</template>

<style scoped>
.action {
  display: inline-flex;
  height: 40px;
  box-sizing: border-box;
  align-items: center;
  justify-content: center;
  padding: 0 16px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-fg);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
}

.action:hover {
  border-color: var(--nf-faint);
}

.primary {
  border-color: var(--nf-fg);
  background: var(--nf-fg);
  color: var(--nf-surface);
}

.primary:hover {
  border-color: var(--nf-fg-soft);
  background: var(--nf-fg-soft);
}
</style>
