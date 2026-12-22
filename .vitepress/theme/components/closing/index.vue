<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'
</script>

<template>
  <section class="closing">
    <h2 class="title">Write your first server</h2>
    <p class="text">
      The guide starts with an echo server and ends with a small chat room.
    </p>
    <div class="actions">
      <a class="button primary" :href="withBase('/guide/first-server')">
        Start the guide <ArrowRight class="arrow" :size="15" />
      </a>
      <a class="button" :href="withBase('/tutorial/')">Build a game server</a>
    </div>
  </section>
</template>

<style scoped>
.closing {
  text-align: center;
}

.title {
  margin: 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(38px, 6vw, 80px);
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.05em;
}

.text {
  margin: 24px 0 0;
  color: var(--nf-muted);
  font-size: 17px;
  line-height: 1.6;
  text-wrap: balance;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 32px;
}

.button {
  display: flex;
  height: 42px;
  box-sizing: border-box;
  align-items: center;
  gap: 8px;
  padding: 0 18px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-fg);
  font-size: 14px;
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

.arrow {
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.button:hover .arrow {
  transform: translateX(3px);
}
</style>
