/**
 * 生词本 store（架构 §4.4 / §5）。
 *
 * 持久化 `raa:favorites`（Favorite = { wordId, rootId, addedAt }），
 * 以 wordId 唯一去重。复杂逻辑仅「排序/过滤」，无业务算法下沉需求。
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { storage } from '@/services/storageService';
import { schedulePush } from '@/services/syncTrigger';
import type { Favorite } from '@/types/dictionary';

const STORAGE_KEY = 'raa:favorites';

/** 从本地存储读取并做基本形状校验，容忍非法数据 */
function loadFavorites(): Favorite[] {
  const stored = storage.get<Favorite[] | null>(STORAGE_KEY, null);
  if (!Array.isArray(stored)) {
    return [];
  }
  return stored.filter(
    (item): item is Favorite =>
      Boolean(item) &&
      typeof item.wordId === 'string' &&
      typeof item.rootId === 'string',
  );
}

export const useFavoritesStore = defineStore('favorites', () => {
  const favorites = ref<Favorite[]>(loadFavorites());

  function persist(): void {
    storage.set(STORAGE_KEY, favorites.value);
    schedulePush();
  }

  function isFavorite(wordId: string): boolean {
    return favorites.value.some((item) => item.wordId === wordId);
  }

  function add(wordId: string, rootId: string): void {
    if (isFavorite(wordId)) {
      return;
    }
    favorites.value.push({ wordId, rootId, addedAt: Date.now() });
    persist();
  }

  function toggle(wordId: string, rootId: string): void {
    if (isFavorite(wordId)) {
      remove(wordId);
    } else {
      add(wordId, rootId);
    }
  }

  function remove(wordId: string): void {
    favorites.value = favorites.value.filter((item) => item.wordId !== wordId);
    persist();
  }

  function list(sortBy: 'time' | 'alpha' = 'time'): Favorite[] {
    const copy = [...favorites.value];
    if (sortBy === 'alpha') {
      copy.sort((a, b) => a.wordId.localeCompare(b.wordId));
    } else {
      copy.sort((a, b) => b.addedAt - a.addedAt);
    }
    return copy;
  }

  return { isFavorite, toggle, list, remove };
});
