import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useReviewStore } from '../review';
import { storage } from '@/services/storageService';

const STORAGE_KEY = 'raa:review';

describe('review store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    storage.remove(STORAGE_KEY);
  });

  it('初始空状态', () => {
    const store = useReviewStore();
    expect(store.records).toEqual([]);
    expect(store.dueRootIds(0)).toEqual([]);
  });

  it('enqueueRoot 将词根加入复习队列（首次，level=0，立即到期）', () => {
    const store = useReviewStore();
    const now = new Date('2026-12-10T12:00:00Z').getTime();
    store.enqueueRoot('root_a', now);
    expect(store.records).toHaveLength(1);
    expect(store.records[0].rootId).toBe('root_a');
    expect(store.records[0].level).toBe(0);
    expect(store.records[0].nextReviewAt).toBe(now);
  });

  it('enqueueRoot 重复入队不产生重复记录', () => {
    const store = useReviewStore();
    const now = 1000;
    store.enqueueRoot('root_a', now);
    store.enqueueRoot('root_a', now);
    expect(store.records).toHaveLength(1);
  });

  it('review 评分后更新记录并持久化', () => {
    const store = useReviewStore();
    const now = new Date('2026-12-10T12:00:00Z').getTime();
    store.enqueueRoot('root_a', now);
    store.review('root_a', 'good', now);
    expect(store.records[0].level).toBe(1);
    expect(store.records[0].history).toHaveLength(1);

    // 持久化验证
    setActivePinia(createPinia());
    const restored = useReviewStore();
    expect(restored.records).toHaveLength(1);
    expect(restored.records[0].level).toBe(1);
  });

  it('dueRootIds 只返回到期词根', () => {
    const store = useReviewStore();
    const now = 1000;
    store.enqueueRoot('a', now);
    store.enqueueRoot('b', now);
    // 复习 a 到下一档（未来），b 保持到期
    store.review('a', 'good', now);
    const due = store.dueRootIds(now);
    expect(due).toEqual(['b']);
  });

  it('reset 清空', () => {
    const store = useReviewStore();
    store.enqueueRoot('a', 1000);
    store.reset();
    expect(store.records).toEqual([]);
  });
});
