<script setup lang="ts">
withDefaults(
  defineProps<{
    /** 实际存在词根的首字母集合（来自 dictionaryStore.getLetters()） */
    letters: string[];
    /** 当前选中的字母 */
    active?: string;
  }>(),
  { active: '' },
);

const emit = defineEmits<{
  (e: 'select', letter: string): void;
}>();

function onSelect(letter: string): void {
  emit('select', letter);
}
</script>

<template>
  <nav class="letter-index" aria-label="字母索引">
    <button
      v-for="letter in letters"
      :key="letter"
      type="button"
      class="letter-index__item"
      :class="{ 'letter-index__item--active': letter === active }"
      :aria-label="`查看 ${letter.toUpperCase()} 开头的词根`"
      :aria-current="letter === active ? 'true' : undefined"
      @click="onSelect(letter)"
    >
      {{ letter.toUpperCase() }}
    </button>
  </nav>
</template>

<style scoped>
.letter-index {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.letter-index__item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 32px;
  height: 32px;
  padding: 0 6px;
  border-radius: 8px;
  font-size: 0.85rem;
  color: var(--text-dim);
  background: transparent;
  transition:
    background-color 0.15s ease,
    color 0.15s ease;
}

.letter-index__item:hover {
  background: var(--bg-hover);
  color: var(--text);
}

.letter-index__item:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.letter-index__item--active {
  background: var(--accent);
  color: #0f2a24;
  font-weight: 700;
}
</style>
