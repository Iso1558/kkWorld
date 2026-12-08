<script setup lang="ts">
import type { Root } from '@/types/dictionary';
import EmptyState from '@/components/common/EmptyState.vue';
import RootDetail from '@/components/root/RootDetail.vue';
import WordCard from '@/components/word/WordCard.vue';

defineProps<{
  /** 今日待背词根 */
  roots: Root[];
}>();

const emit = defineEmits<{
  (e: 'complete'): void;
}>();

function handleComplete(): void {
  emit('complete');
}
</script>

<template>
  <section class="daily-plan">
    <EmptyState
      v-if="roots.length === 0"
      title="今日暂无待背词根"
      description="全部词根已学习完成，或词典尚未加载。"
    />

    <template v-else>
      <div v-for="root in roots" :key="root.id" class="daily-plan__root">
        <RootDetail :root="root" />
        <div class="daily-plan__words">
          <WordCard v-for="word in root.words" :key="word.id" :hit="{ word, root }" />
        </div>
      </div>

      <button type="button" class="daily-plan__complete" @click="handleComplete">
        完成今日学习
      </button>
    </template>
  </section>
</template>

<style scoped>
.daily-plan {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.daily-plan__root {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.daily-plan__words {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.daily-plan__complete {
  align-self: center;
  min-width: 200px;
  min-height: 48px;
  padding: 12px 24px;
  border-radius: var(--radius);
  font-size: 1rem;
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
  transition:
    filter 0.2s ease,
    transform 0.15s ease;
}

.daily-plan__complete:hover {
  filter: brightness(1.06);
}

.daily-plan__complete:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.daily-plan__complete:active {
  transform: translateY(1px);
}
</style>
