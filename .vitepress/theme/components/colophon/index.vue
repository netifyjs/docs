<script lang="ts" setup>
/**
 * One footer link
 */
type Link = {
  /**
   * What it says
   */
  readonly text: string
  /**
   * Where it goes
   */
  readonly href: string
}

/**
 * Links on the right
 */
const LINKS: readonly Link[] = [
  { text: 'GitHub', href: 'https://github.com/netifyjs/netify' },
  { text: 'npm', href: 'https://www.npmjs.com/package/@netifyjs/netify' },
  { text: 'Releases', href: 'https://github.com/netifyjs/netify/releases' },
]
</script>

<template>
  <footer class="colophon">
    <div class="inner">
      <span>Released under the MIT licence.</span>
      <nav class="links" aria-label="Project">
        <a v-for="link in LINKS" :key="link.text" :href="link.href">{{
          link.text
        }}</a>
      </nav>
    </div>
  </footer>
</template>

<style scoped>
.colophon {
  border-top: 1px solid var(--nf-line);
}

.inner {
  display: flex;
  max-width: 1200px;
  box-sizing: border-box;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 20px;
  margin: 0 auto;
  padding: 32px;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.links {
  display: flex;
  gap: 24px;
}

.links a {
  color: inherit;
  text-decoration: none;
  transition: color 0.15s;
}

.links a:hover {
  color: var(--nf-fg);
}
</style>
