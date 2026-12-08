<script setup lang="ts">
import { computed } from 'vue';
import { useFavoritesStore } from '@/stores/favorites';

const props = defineProps<{
  /** 单词全库唯一 id */
  wordId: string;
  /** 所属词根 id（冗余，便于跳转词根） */
  rootId: string;
}>();

const favorites = useFavoritesStore();
const isFavorite = computed(() => favorites.isFavorite(props.wordId));

function handleClick(): void {
  favorites.toggle(props.wordId, props.rootId);
}
</script>

<template>
  <button
    type="button"
    class="fav-btn"
    :class="{ 'fav-btn--active': isFavorite }"
    :aria-label="isFavorite ? '取消收藏' : '加入收藏'"
    :aria-pressed="isFavorite"
    :title="isFavorite ? '取消收藏' : '加入收藏'"
    @click="handleClick"
  >
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      :fill="isFavorite ? 'currentColor' : 'none'"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <polygon
        points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
      />
    </svg>
  </button>
</template>

<style scoped>
.fav-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  color: var(--text-dim);
  background: transparent;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.fav-btn:hover {
  background: var(--bg-hover);
  color: var(--accent-2);
}

.fav-btn:focus-visible {
  outline: 2px solid var(--accent-2);
  outline-offset: 2px;
}

.fav-btn--active {
  color: var(--accent-2);
}
</style>
