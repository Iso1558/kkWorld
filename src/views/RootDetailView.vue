<script setup lang="ts">
import { computed, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useDictionaryStore } from '@/stores/dictionary';
import type { Root } from '@/types/dictionary';
import RootDetail from '@/components/root/RootDetail.vue';
import WordCard from '@/components/word/WordCard.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import EmptyState from '@/components/common/EmptyState.vue';

const props = defineProps<{ rootId: string }>();

const route = useRoute();
const dict = useDictionaryStore();

const root = computed<Root | undefined>(() =>
  dict.status === 'ready' ? dict.getRootById(props.rootId) : undefined,
);

const anchorWordId = computed<string | undefined>(() =>
  typeof route.query.wordId === 'string' ? route.query.wordId : undefined,
);

// 词根就绪或锚点变化时，定位到 query.wordId 对应的单词卡片
watch(
  () => [root.value, anchorWordId.value] as const,
  ([currentRoot, wordId]) => {
    if (currentRoot && wordId) {
      document.getElementById(`word-${wordId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  },
  { immediate: true, flush: 'post' },
);
</script>

<template>
  <div class="container root-detail-view">
    <LoadingSpinner
      v-if="dict.status === 'idle' || dict.status === 'loading'"
      label="词典加载中…"
    />

    <EmptyState
      v-else-if="dict.status === 'error'"
      title="词典加载失败"
      :description="dict.error ?? '请检查网络后重试'"
    />

    <EmptyState v-else-if="!root" title="未找到该词根" description="该词根可能不存在，或链接已失效。" />

    <template v-else>
      <RouterLink to="/dictionary" class="root-detail-view__back">← 返回词根词典</RouterLink>

      <RootDetail :root="root" />

      <section class="root-detail-view__words">
        <h2 class="root-detail-view__section-title serif-title">衍生词</h2>
        <div
          v-for="word in root.words"
          :key="word.id"
          :id="`word-${word.id}`"
          class="root-detail-view__word"
          :class="{ 'root-detail-view__word--anchor': word.id === anchorWordId }"
        >
          <WordCard :hit="{ word, root }" />
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.root-detail-view {
  padding-top: 32px;
  padding-bottom: 64px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.root-detail-view__back {
  align-self: flex-start;
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-size: 0.85rem;
  color: var(--text-dim);
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.root-detail-view__back:hover {
  background: var(--bg-hover);
  color: var(--text);
}

.root-detail-view__words {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.root-detail-view__section-title {
  font-size: 1.3rem;
  color: var(--text);
}

.root-detail-view__word {
  scroll-margin-top: 24px;
  transition: box-shadow 0.3s ease;
}

.root-detail-view__word--anchor {
  box-shadow: 0 0 0 2px var(--accent);
  border-radius: var(--radius);
}
</style>
