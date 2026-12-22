<script lang="ts" setup>
import { useRoute } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import { watch } from 'vue'

import Appearance from '#theme/components/appearance/index.vue'
import Breadcrumb from '#theme/components/breadcrumb/index.vue'
import Mark from '#theme/components/mark/index.vue'
import Outline from '#theme/components/outline/index.vue'
import Rail from '#theme/components/rail/index.vue'
import Search from '#theme/components/search/index.vue'
import Version from '#theme/components/version/index.vue'

/**
 * The default layout
 */
const { Layout } = DefaultTheme

/**
 * The current route
 */
const route = useRoute()

watch(
  (): string => route.path,
  (): void => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    document
      .querySelector<HTMLElement>('.VPDoc .content-container')
      ?.animate(
        [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1 }],
        { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      )
  },
  { flush: 'post' },
)
</script>

<template>
  <Layout>
    <template #nav-bar-title-before>
      <Mark />
    </template>
    <template #nav-bar-title-after>
      <span class="badge">Docs</span>
    </template>
    <template #nav-bar-content-before>
      <Version class="version" />
    </template>
    <template #nav-bar-content-after>
      <Appearance class="theme" />
    </template>

    <template #sidebar-nav-before>
      <Rail />
      <Search />
    </template>

    <template #doc-top>
      <div class="progress" aria-hidden="true" />
    </template>
    <template #doc-before>
      <Breadcrumb />
    </template>
    <template #aside-outline-before>
      <Outline />
    </template>
  </Layout>
</template>

<style scoped>
.badge {
  margin-left: 4px;
  padding: 2px 6px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  font-weight: 500;
  line-height: 14px;
  letter-spacing: 0;
  text-transform: uppercase;
}

.version {
  margin-right: 8px;
}

@media (max-width: 767px) {
  .version {
    display: none;
  }
}

.theme {
  margin-left: 4px;
}

.progress {
  display: none;
}

@supports (animation-timeline: scroll()) {
  .progress {
    position: fixed;
    z-index: calc(var(--vp-z-index-nav) + 1);
    top: 0;
    right: 0;
    left: 0;
    display: block;
    height: 1px;
    background: var(--nf-fg);
    transform-origin: left;
    animation: read linear;
    animation-timeline: scroll(root);
    pointer-events: none;
  }

  @media (min-width: 960px) {
    .progress {
      top: calc(var(--vp-nav-height) - 1px);
    }
  }
}

@keyframes read {
  from {
    transform: scaleX(0);
  }
}
</style>
