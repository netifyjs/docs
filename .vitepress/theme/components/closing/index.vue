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
  position: relative;
  overflow: hidden;
  padding: 152px 32px 160px;
  text-align: center;
  isolation: isolate;
}

.closing::before,
.closing::after {
  position: absolute;
  z-index: -1;
  inset: 0;
  content: '';
  pointer-events: none;
}

.closing::before {
  background-image: radial-gradient(
    circle at 1px 1px,
    var(--nf-edge) 1px,
    transparent 0
  );
  background-size: 18px 18px;
  mask-image: radial-gradient(
    ellipse 60% 70% at 50% 50%,
    #000 20%,
    transparent 75%
  );
}

.closing::after {
  background: radial-gradient(
    ellipse 36% 32% at 50% 52%,
    color-mix(in srgb, var(--nf-fg) 9%, transparent),
    transparent 70%
  );
  animation: breathe 6s ease-in-out infinite;
}

@keyframes breathe {
  50% {
    opacity: 0.55;
  }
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

@media (max-width: 640px) {
  .closing {
    padding: 104px 20px 112px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cursor,
  .closing::after {
    animation: none;
  }
}
</style>
