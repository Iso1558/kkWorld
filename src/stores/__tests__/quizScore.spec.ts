import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useQuizScoreStore } from '@/stores/quizScore';
import { storage } from '@/services/storageService';

const STORAGE_KEY = 'raa:quiz';

describe('quizScore store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    storage.remove(STORAGE_KEY);
  });

  it('初始为空', () => {
    const store = useQuizScoreStore();
    expect(store.records).toEqual([]);
  });

  it('add 追加一轮成绩并持久化', () => {
    const store = useQuizScoreStore();
    store.add(8, 10);
    store.add(5, 10);
    expect(store.records).toHaveLength(2);
    expect(store.records[0]).toMatchObject({ correct: 8, total: 10 });
    expect(store.records[1]).toMatchObject({ correct: 5, total: 10 });
  });

  it('records 按时间升序', () => {
    const store = useQuizScoreStore();
    store.add(3, 10);
    store.add(9, 10);
    expect(store.records[0].correct).toBe(3);
    expect(store.records[1].correct).toBe(9);
  });

  it('reset 清空记录', () => {
    const store = useQuizScoreStore();
    store.add(8, 10);
    store.reset();
    expect(store.records).toEqual([]);
  });
});
