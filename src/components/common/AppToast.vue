<script setup lang="ts">
import { useToast } from '@/composables/useToast';

const { state, hide } = useToast();
</script>

<template>
  <Transition name="toast">
    <div
      v-if="state.visible"
      class="toast"
      :class="`toast--${state.type}`"
      role="status"
      aria-live="polite"
    >
      <span class="toast__message">{{ state.message }}</span>
      <button type="button" class="toast__close" aria-label="关闭提示" @click="hide">
        ×
      </button>
    </div>
  </Transition>
</template>

<style scoped>
.toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: min(90vw, 420px);
  padding: 12px 16px;
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  transform: translateX(-50%);
}

.toast__message {
  font-size: 0.9rem;
  line-height: 1.4;
}

.toast__close {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 1.1rem;
  line-height: 1;
  opacity: 0.8;
  transition: opacity 0.15s ease;
}

.toast__close:hover {
  opacity: 1;
}

.toast--info {
  background: var(--bg-elev);
  color: var(--text);
  border: 1px solid var(--border);
}

.toast--success {
  background: var(--accent);
  color: #0f2a24;
}

.toast--error {
  background: var(--danger);
  color: #ffffff;
}

/* 进入/离开过渡 */
.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 12px);
}
</style>
