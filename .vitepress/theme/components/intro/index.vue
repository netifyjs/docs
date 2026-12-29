<template>
  <header class="intro">
    <h2 class="title"><slot name="title" /></h2>
    <div v-if="$slots['default']" class="text"><slot /></div>
  </header>
</template>

<style scoped>
.title {
  max-width: 720px;
  margin: 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(30px, 3.4vw, 46px);
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.text {
  max-width: 560px;
  margin-top: 18px;
  color: var(--nf-muted);
  font-size: 17px;
  line-height: 1.65;
  text-wrap: pretty;
}

.text :deep(a) {
  color: var(--nf-fg);
  text-decoration: underline;
  text-decoration-color: var(--nf-rule);
  text-underline-offset: 4px;
}

.text :deep(a:hover) {
  text-decoration-color: var(--nf-fg);
}
</style>
