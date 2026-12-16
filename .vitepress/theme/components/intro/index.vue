<script lang="ts" setup>
/**
 * What sits above the heading
 */
type IntroProps = {
  /**
   * Short label over the title
   */
  readonly label: string
}

/**
 * Settings from the parent
 */
const props = defineProps<IntroProps>()
</script>

<template>
  <header class="intro">
    <p class="label">{{ props.label }}</p>
    <div class="row">
      <h2 class="title"><slot name="title" /></h2>
      <p v-if="$slots['default']" class="text"><slot /></p>
    </div>
  </header>
</template>

<style scoped>
.label {
  margin: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.label::before {
  margin-right: 12px;
  padding: 3px 6px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-fg);
  content: counter(section, decimal-leading-zero);
  letter-spacing: 0.04em;
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px 64px;
  margin-top: 18px;
}

.title {
  max-width: 600px;
  margin: 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(32px, 4.2vw, 48px);
  font-weight: 500;
  line-height: 1.05;
  letter-spacing: -0.037em;
  text-wrap: balance;
}

.text {
  max-width: 440px;
  margin: 0;
  color: var(--nf-muted);
  font-size: 16px;
  line-height: 1.65;
  text-wrap: pretty;
}
</style>
