<script setup lang="ts">
withDefaults(
  defineProps<{
    /** 无障碍读屏文案 */
    label?: string;
  }>(),
  { label: '加载中…' },
);
</script>

<template>
  <div class="spinner-wrap" role="status" aria-live="polite">
    <svg class="spinner" viewBox="0 0 50 50" aria-hidden="true">
      <circle
        class="spinner__track"
        cx="25"
        cy="25"
        r="20"
        fill="none"
        stroke="currentColor"
        stroke-width="4"
        opacity="0.2"
      />
      <circle
        class="spinner__head"
        cx="25"
        cy="25"
        r="20"
        fill="none"
        stroke="currentColor"
        stroke-width="4"
        stroke-linecap="round"
        stroke-dasharray="80 200"
      />
    </svg>
    <span class="visually-hidden">{{ label }}</span>
  </div>
</template>

<style scoped>
.spinner-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 24px;
  color: var(--accent);
}

.spinner {
  width: 40px;
  height: 40px;
  animation: spinner-rotate 0.9s linear infinite;
}

@keyframes spinner-rotate {
  to {
    transform: rotate(360deg);
  }
}
</style>
