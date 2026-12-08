<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useFavoritesStore } from '@/stores/favorites';
import { useDictionaryStore } from '@/stores/dictionary';
import { formatFavoriteTime } from '@/utils/format';
import type { Favorite, WordHit } from '@/types/dictionary';
import WordCard from '@/components/word/WordCard.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import EmptyState from '@/components/common/EmptyState.vue';

const router = useRouter();
const favorites = useFavoritesStore();
const dict = useDictionaryStore();

const sortBy = ref<'time' | 'alpha'>('time');

interface FavoriteItem {
  favorite: Favorite;
  hit: WordHit;
}

const items = computed<FavoriteItem[]>(() => {
  if (dict.status !== 'ready') {
    return [];
  }
  const list = favorites.list(sortBy.value);
  const hitById = new Map(
    dict.getWordsByIds(list.map((favorite) => favorite.wordId)).map((hit) => [hit.word.id, hit]),
  );
  return list
    .map((favorite) => ({ favorite, hit: hitById.get(favorite.wordId) }))
    .filter((item): item is FavoriteItem => item.hit !== undefined);
});

function setSort(mode: 'time' | 'alpha'): void {
  sortBy.value = mode;
}

function openRoot(hit: WordHit): void {
  void router.push({
    name: 'root-detail',
    params: { rootId: hit.root.id },
    query: { wordId: hit.word.id },
  });
}
</script>

<template>
  <div class="container favorites">
    <h1 class="favorites__title serif-title">生词本</h1>

    <LoadingSpinner
      v-if="dict.status === 'idle' || dict.status === 'loading'"
      label="词典加载中…"
    />

    <EmptyState
      v-else-if="dict.status === 'error'"
      title="词典加载失败"
      :description="dict.error ?? '请检查网络后重试'"
    />

    <template v-else>
      <div class="favorites__toolbar">
        <span class="text-dim text-small">共 {{ items.length }} 个单词</span>
        <div class="favorites__sort" role="group" aria-label="排序方式">
          <button
            type="button"
            class="favorites__sort-btn"
            :class="{ 'favorites__sort-btn--active': sortBy === 'time' }"
            @click="setSort('time')"
          >
            最新收藏
          </button>
          <button
            type="button"
            class="favorites__sort-btn"
            :class="{ 'favorites__sort-btn--active': sortBy === 'alpha' }"
            @click="setSort('alpha')"
          >
            字母排序
          </button>
        </div>
      </div>

      <div v-if="items.length" class="favorites__list">
        <div v-for="item in items" :key="item.favorite.wordId" class="favorites__item">
          <div class="favorites__meta">
            <span class="text-small text-dim">
              收藏于 {{ formatFavoriteTime(item.favorite.addedAt) }}
            </span>
            <button type="button" class="favorites__root-link" @click="openRoot(item.hit)">
              {{ item.hit.root.root }} →
            </button>
          </div>
          <WordCard :hit="item.hit" />
        </div>
      </div>

      <EmptyState
        v-else
        title="生词本还是空的"
        description="在单词卡片上点击星标，把生词收进来。"
      />
    </template>
  </div>
</template>

<style scoped>
.favorites {
  padding-top: 40px;
  padding-bottom: 64px;
}

.favorites__title {
  font-size: clamp(1.6rem, 4vw, 2.4rem);
  color: var(--accent);
  margin-bottom: 16px;
}

.favorites__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.favorites__sort {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg);
}

.favorites__sort-btn {
  padding: 6px 12px;
  border-radius: 8px;
  font-size: 0.85rem;
  color: var(--text-dim);
  transition:
    background-color 0.15s ease,
    color 0.15s ease;
}

.favorites__sort-btn--active {
  background: var(--accent);
  color: #0f2a24;
  font-weight: 700;
}

.favorites__list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.favorites__item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.favorites__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.favorites__root-link {
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 0.8rem;
  color: var(--accent);
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.favorites__root-link:hover {
  background: var(--bg-hover);
  border-color: var(--accent);
}
</style>
