<script setup lang="ts">
withDefaults(
  defineProps<{
    /** 空态标题 */
    title: string;
    /** 空态说明 */
    description?: string;
  }>(),
  { description: '' },
);
</script>

<template>
  <div class="empty-state">
    <svg
      class="empty-state__icon"
      viewBox="0 0 24 24"
      width="40"
      height="40"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M22 12h-6l-2 3h-4l-2-3H2" />
      <path
        d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"
      />
    </svg>
    <h3 class="empty-state__title">{{ title }}</h3>
    <p v-if="description" class="empty-state__desc">{{ description }}</p>
    <div v-if="$slots.default" class="empty-state__action">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 48px 24px;
  text-align: center;
  color: var(--text-dim);
}

.empty-state__icon {
  color: var(--text-dim);
  opacity: 0.7;
  margin-bottom: 4px;
}

.empty-state__title {
  font-family: var(--font-serif-title);
  font-size: 1.15rem;
  color: var(--text);
}

.empty-state__desc {
  max-width: 320px;
  font-size: 0.9rem;
}

.empty-state__action {
  margin-top: 8px;
}
</style>
