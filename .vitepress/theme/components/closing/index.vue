<script lang="ts" setup>
import { withBase } from 'vitepress'
</script>

<template>
  <section class="closing">
    <p class="command">$ bun add @netifyjs/netify</p>
    <h2 class="title">
      Write your first server<span class="cursor" aria-hidden="true">_</span>
    </h2>
    <div class="actions">
      <a class="button primary" :href="withBase('/guide/first-server')">
        Start the guide
      </a>
      <a class="button" href="https://github.com/netifyjs/netify">GitHub</a>
    </div>
  </section>
</template>

<style scoped>
.closing {
  text-align: center;
}

.command {
  margin: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
}

.title {
  margin: 20px 0 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(36px, 5vw, 56px);
  font-weight: 500;
  line-height: 1.05;
  letter-spacing: -0.036em;
}

.cursor {
  animation: blink 1.05s steps(1) infinite;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 40px;
}

.button {
  display: flex;
  height: 46px;
  box-sizing: border-box;
  align-items: center;
  padding: 0 20px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-fg);
  font-size: 15px;
  font-weight: 500;
  text-decoration: none;
  transition:
    border-color 0.15s,
    opacity 0.15s;
}

.button:hover {
  border-color: var(--nf-faint);
}

.button.primary {
  border-color: var(--nf-fg);
  background: var(--nf-fg);
  color: var(--nf-surface);
}

.button.primary:hover {
  opacity: 0.88;
}

@media (prefers-reduced-motion: reduce) {
  .cursor {
    animation: none;
  }
}
</style>
