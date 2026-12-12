<script lang="ts" setup>
import Terminal from '#theme/components/terminal/index.vue'
</script>

<template>
  <section id="why" class="why">
    <div class="principle">
      <div class="intro">
        <p class="label">Why Netify</p>
        <h2 class="title">
          Framing built in, and one<br />handler for every transport
        </h2>
      </div>
      <div class="body">
        <div class="copy">
          <div class="point">
            <span class="index">01</span>
            <h3>Framing and codecs built in</h3>
            <p>
              There are decoders for length-prefixed, line and delimited
              messages, and encoders for your replies. Slow readers get cut off
              before they eat your memory. Your handler only gets whole
              messages.
            </p>
          </div>
          <div class="point">
            <span class="index">02</span>
            <h3>Same handler on every transport</h3>
            <p>
              A handler is a class with a <code>channelRead</code> method. It
              runs over TCP, UDP and WebSocket without changes, so desktop and
              browser players can share one server. The class names come from
              Netty.
            </p>
          </div>
        </div>
        <Terminal />
      </div>
    </div>
  </section>
</template>

<style scoped>
.principle {
  display: flex;
  flex-direction: column;
  gap: 64px;
}

.label {
  margin: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  font-weight: 400;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.title {
  margin: 14px 0 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(30px, 3.2vw, 46px);
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: -0.03em;
}

.body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: stretch;
  gap: clamp(24px, 4vw, 64px);
}

.copy {
  display: flex;
  flex-direction: column;
}

.point {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 28px 0 32px;
  border-top: 1px solid var(--nf-line-strong);
}

.point:last-child {
  border-bottom: 1px solid var(--nf-line-strong);
}

.index {
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  letter-spacing: 0.1em;
}

.point h3 {
  margin: 4px 0 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: 19px;
  font-weight: 500;
  letter-spacing: -0.02em;
}

.copy p {
  max-width: 560px;
  margin: 0;
  color: var(--nf-muted);
  font-size: 15.5px;
  line-height: 1.65;
  text-wrap: pretty;
}

.copy p code {
  color: var(--nf-fg);
  font-family: var(--vp-font-family-mono);
  font-size: 0.88em;
}

@media (max-width: 960px) {
  .body {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
