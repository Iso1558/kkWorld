<script setup lang="ts">
import type { Root } from '@/types/dictionary';

defineProps<{
  /** 词根 */
  root: Root;
}>();
</script>

<template>
  <header class="root-detail">
    <h2 class="root-detail__root serif-title">{{ root.root }}</h2>
    <p class="root-detail__meaning">{{ root.meaning }}</p>

    <div v-if="root.variants.length" class="root-detail__variants row-wrap">
      <span v-for="variant in root.variants" :key="variant" class="root-detail__variant">
        {{ variant }}
      </span>
    </div>

    <div v-if="root.etymology" class="root-detail__etymology">
      <h3 class="root-detail__label">溯源</h3>
      <p class="root-detail__etymology-text root-detail__etymology-text--preline">{{ root.etymology }}</p>
    </div>
  </header>
</template>

<style scoped>
.root-detail {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.root-detail__root {
  font-size: 2rem;
  color: var(--accent);
  overflow-wrap: anywhere;
}

.root-detail__meaning {
  font-size: 1.05rem;
  color: var(--text);
}

.root-detail__variants {
  margin-top: 2px;
}

.root-detail__variant {
  padding: 2px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 0.8rem;
  color: var(--text-dim);
  background: var(--bg);
}

.root-detail__etymology {
  margin-top: 8px;
  padding: 12px 14px;
  border-left: 3px solid var(--accent);
  border-radius: 0 var(--radius) var(--radius) 0;
  background: var(--bg-elev);
}

.root-detail__label {
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: var(--accent);
  margin-bottom: 4px;
}

.root-detail__etymology-text {
  font-size: 0.9rem;
  color: var(--text-dim);
}

.root-detail__etymology-text--preline {
  white-space: pre-line;
}
</style>
