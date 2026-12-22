<template>
  <header class="intro">
    <h2 class="title"><slot name="title" /></h2>
    <div v-if="$slots['default']" class="text"><slot /></div>
  </header>
</template>

<style scoped>
.intro {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  align-items: end;
  gap: 20px 64px;
}

.title {
  margin: 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(34px, 4.4vw, 60px);
  font-weight: 500;
  line-height: 1.02;
  letter-spacing: -0.045em;
  text-wrap: balance;
}

.text {
  max-width: 480px;
  color: var(--nf-muted);
  font-size: 17px;
  line-height: 1.6;
  text-wrap: pretty;
}

@media (max-width: 860px) {
  .intro {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
