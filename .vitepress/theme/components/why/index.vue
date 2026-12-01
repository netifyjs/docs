<script lang="ts" setup>
import Terminal from '#theme/components/terminal/index.vue'
</script>

<template>
  <section id="why" class="why">
    <div class="principle">
      <div class="intro">
        <p class="label">Why Netify</p>
        <h2 class="title">Less code between<br />the socket and your game</h2>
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
  gap: 48px;
}

.label {
  margin: 0;
  color: var(--nf-muted);
  font-size: 20px;
  font-weight: 500;
}

.title {
  margin: 8px 0 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(44px, 5vw, 64px);
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.045em;
}

.body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: stretch;
  gap: 14px;
}

.copy {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.point {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 30px 32px 32px;
  border: 1px solid var(--nf-line-strong);
  border-radius: 18px;
}

.index {
  align-self: flex-start;
  padding: 1px 7px;
  border: 1px solid var(--nf-line-strong);
  border-radius: 6px;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
}

.point h3 {
  margin: 6px 0 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.02em;
}

.copy p {
  max-width: 640px;
  margin: 0;
  color: var(--nf-muted);
  font-size: 17px;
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
