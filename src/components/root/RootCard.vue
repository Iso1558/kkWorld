<script setup lang="ts">
import type { Root } from '@/types/dictionary';
import { formatWordCount } from '@/utils/format';

const props = defineProps<{
  /** 词根 */
  root: Root;
}>();

const emit = defineEmits<{
  (e: 'open', root: Root): void;
}>();

function handleOpen(): void {
  emit('open', props.root);
}
</script>

<template>
  <button type="button" class="root-card" @click="handleOpen">
    <span class="root-card__body">
      <span class="root-card__root serif-title">{{ root.root }}</span>
      <span class="root-card__meaning">{{ root.meaning }}</span>
    </span>
    <span class="root-card__count">{{ formatWordCount(root.words.length) }}</span>
  </button>
</template>

<style scoped>
.root-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding: 16px;
  text-align: left;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
  color: var(--text);
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    transform 0.15s ease;
}

.root-card:hover {
  border-color: var(--accent);
  background: var(--bg-hover);
}

.root-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.root-card:active {
  transform: translateY(1px);
}

.root-card__body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.root-card__root {
  font-size: 1.35rem;
  color: var(--accent);
  overflow-wrap: anywhere;
}

.root-card__meaning {
  font-size: 0.9rem;
  color: var(--text-dim);
}

.root-card__count {
  flex-shrink: 0;
  font-size: 0.8rem;
  color: var(--text-dim);
  background: var(--bg);
  border-radius: 999px;
  padding: 4px 10px;
}
</style>
