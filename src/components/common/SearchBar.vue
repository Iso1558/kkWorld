<script setup lang="ts">
withDefaults(
  defineProps<{
    /** v-model 绑定值 */
    modelValue?: string;
    /** 输入占位符 */
    placeholder?: string;
  }>(),
  {
    modelValue: '',
    placeholder: '搜索词根、单词或中文释义',
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
  (e: 'clear'): void;
}>();

function onInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  emit('update:modelValue', input.value);
}

function onClear(): void {
  emit('update:modelValue', '');
  emit('clear');
}
</script>

<template>
  <div class="search-bar">
    <svg
      class="search-bar__icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
    <input
      class="search-bar__input"
      type="search"
      enterkeyhint="search"
      :value="modelValue"
      :placeholder="placeholder"
      :aria-label="placeholder"
      @input="onInput"
    />
    <button
      v-if="modelValue"
      type="button"
      class="search-bar__clear"
      aria-label="清空搜索"
      @click="onClear"
    >
      <svg
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  min-height: 44px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
  color: var(--text-dim);
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.search-bar:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent);
}

.search-bar__icon {
  flex-shrink: 0;
}

.search-bar__input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font-size: 1rem;
}

.search-bar__input::placeholder {
  color: var(--text-dim);
}

/* 隐藏 WebKit 原生清除按钮，统一使用自定义清除 */
.search-bar__input::-webkit-search-cancel-button {
  -webkit-appearance: none;
  appearance: none;
}

.search-bar__clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  color: var(--text-dim);
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.search-bar__clear:hover {
  background: var(--bg-hover);
  color: var(--text);
}
</style>
