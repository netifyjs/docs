<template>
  <div class="listing"><slot /></div>
</template>

<style scoped>
.listing {
  min-width: 0;
}

.listing :deep(div[class*='language-']) {
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
}

.listing :deep(div[class*='language-'] > span.lang),
.listing :deep(div[class*='language-'] > button.copy) {
  display: none;
}

.listing :deep(div[class*='language-'] pre) {
  margin: 0;
  overflow-x: auto;
  padding: 22px 24px;
  background: transparent;
}

.listing :deep(div[class*='language-'] pre code) {
  display: block;
  width: fit-content;
  min-width: 100%;
  padding: 0;
  font-family: var(--vp-font-family-mono);
  font-size: var(--listing-size, 13px);
  line-height: 1.75;
}

.listing :deep(.twoslash-hover) {
  margin-bottom: -1px;
  vertical-align: top;
}

@media (max-width: 860px) {
  .listing :deep(div[class*='language-'] pre) {
    padding: 18px 20px;
  }
}
</style>
