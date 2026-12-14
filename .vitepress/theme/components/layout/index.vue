<script lang="ts" setup>
import DefaultTheme from 'vitepress/theme'

import Appearance from '#theme/components/appearance/index.vue'
import Breadcrumb from '#theme/components/breadcrumb/index.vue'
import Mark from '#theme/components/mark/index.vue'
import Outline from '#theme/components/outline/index.vue'
import Search from '#theme/components/search/index.vue'
import Version from '#theme/components/version/index.vue'

/**
 * The default layout
 */
const { Layout } = DefaultTheme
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
      <Search />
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
</style>
