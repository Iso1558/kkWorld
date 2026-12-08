import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useFavoritesStore } from '../favorites';
import { storage } from '@/services/storageService';

const STORAGE_KEY = 'raa:favorites';

describe('favorites store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    storage.remove(STORAGE_KEY);
  });

  it('初始为空', () => {
    const store = useFavoritesStore();
    expect(store.list()).toEqual([]);
    expect(store.isFavorite('w1')).toBe(false);
  });

  it('toggle 添加与取消收藏', () => {
    const store = useFavoritesStore();
    store.toggle('w1', 'r1');
    expect(store.isFavorite('w1')).toBe(true);
    store.toggle('w1', 'r1');
    expect(store.isFavorite('w1')).toBe(false);
  });

  it('remove 生效', () => {
    const store = useFavoritesStore();
    store.toggle('w1', 'r1');
    store.remove('w1');
    expect(store.isFavorite('w1')).toBe(false);
  });

  it('持久化：重建 store 后仍保留', () => {
    const store = useFavoritesStore();
    store.toggle('w1', 'r1');
    // 重新创建 pinia + store，模拟页面刷新
    setActivePinia(createPinia());
    const restored = useFavoritesStore();
    expect(restored.isFavorite('w1')).toBe(true);
  });

  it('list alpha 按 wordId 升序', () => {
    const store = useFavoritesStore();
    store.toggle('word_agent', 'r1');
    store.toggle('word_act', 'r1');
    expect(store.list('alpha').map((f) => f.wordId)).toEqual(['word_act', 'word_agent']);
  });

  it('list time 按 addedAt 倒序', () => {
    vi.useFakeTimers();
    try {
      const store = useFavoritesStore();
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      store.toggle('w1', 'r1');
      vi.setSystemTime(new Date('2026-01-02T00:00:00Z'));
      store.toggle('w2', 'r2');
      expect(store.list('time').map((f) => f.wordId)).toEqual(['w2', 'w1']);
    } finally {
      vi.useRealTimers();
    }
  });
});
