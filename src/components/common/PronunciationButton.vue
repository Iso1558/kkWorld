<script setup lang="ts">
import { watch } from 'vue';
import { useSpeech } from '@/composables/useSpeech';
import { useToast } from '@/composables/useToast';

const props = defineProps<{
  /** 朗读文本（单词文本本身，非音标） */
  text: string;
}>();

const { status, error, speak } = useSpeech();
const toast = useToast();

// 同步 + 异步失败统一走 toast 提示（unsupported 同步置 error，引擎错误异步置 error）
watch(
  error,
  (message) => {
    if (message) {
      toast.show(message, 'error');
    }
  },
  { flush: 'sync' },
);

function handleClick(): void {
  speak(props.text);
}
</script>

<template>
  <button
    type="button"
    class="pron-btn"
    :class="{ 'pron-btn--speaking': status === 'speaking' }"
    :aria-label="`朗读 ${text}`"
    :title="`朗读 ${text}`"
    @click="handleClick"
  >
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  </button>
</template>

<style scoped>
.pron-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  color: var(--accent);
  background: transparent;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.pron-btn:hover {
  background: var(--bg-hover);
}

.pron-btn:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.pron-btn--speaking {
  color: var(--text);
}

.pron-btn--speaking svg {
  animation: pron-pulse 1s ease-in-out infinite;
}

@keyframes pron-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}
</style>
