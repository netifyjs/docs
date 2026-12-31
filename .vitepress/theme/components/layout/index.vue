<script lang="ts" setup>
import { useData } from 'vitepress'
import DefaultTheme from 'vitepress/theme'

import Announce from '#theme/components/announce/index.vue'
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

/**
 * Data for the open page
 */
const page = useData()
</script>

<template>
  <Layout>
    <template #layout-top>
      <Announce v-if="page.frontmatter.value['pageClass'] === 'landing'" />
    </template>

    <template #nav-bar-title-before>
      <Mark />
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
@media (max-width: 959px) {
  .version {
    display: none;
  }
}

@media (min-width: 768px) {
  .theme {
    width: 56px;
    height: calc(var(--vp-nav-height) - 1px);
    border-left: 1px solid var(--nf-line-strong);
  }
}
</style>
