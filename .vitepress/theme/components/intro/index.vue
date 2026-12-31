<template>
  <header class="intro">
    <h2 class="title"><slot name="title" /></h2>
    <div v-if="$slots['default']" class="text"><slot /></div>
  </header>
</template>

<style scoped>
.intro {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  align-items: end;
  gap: 20px 64px;
  padding: 72px var(--gutter, 0) 48px;
  border-bottom: 1px solid var(--nf-line-strong);
}

.title {
  max-width: 560px;
  margin: 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(28px, 3vw, 40px);
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.text {
  max-width: 480px;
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

@media (max-width: 860px) {
  .intro {
    grid-template-columns: minmax(0, 1fr);
    padding-top: 56px;
    padding-bottom: 32px;
  }
}
</style>
