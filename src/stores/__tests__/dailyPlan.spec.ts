import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useDailyPlanStore } from '../dailyPlan';
import { storage } from '@/services/storageService';
import type { Root } from '@/types/dictionary';

const STORAGE_KEY = 'raa:dailyPlan';

function makeRoot(id: string, root: string): Root {
  return { id, root, meaning: '', etymology: '', variants: [], words: [] };
}

const roots: Root[] = [makeRoot('r1', 'act'), makeRoot('r2', 'bell'), makeRoot('r3', 'spect')];

describe('dailyPlan store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    storage.remove(STORAGE_KEY);
  });

  it('初始空状态', () => {
    const store = useDailyPlanStore();
    expect(store.state.completedRootIds).toEqual([]);
    expect(store.getTodayRoots(roots, 3)).toEqual(roots);
  });

  it('completeToday 累积并持久化', () => {
    const store = useDailyPlanStore();
    store.completeToday([roots[0]]);
    expect(store.state.completedRootIds).toEqual(['r1']);
    expect(store.getTodayRoots(roots, 3)).toEqual([roots[1], roots[2]]);

    setActivePinia(createPinia());
    const restored = useDailyPlanStore();
    expect(restored.state.completedRootIds).toEqual(['r1']);
  });

  it('markActive 跨天仅更新日期标记', () => {
    const store = useDailyPlanStore();
    store.markActive('2026-01-01');
    expect(store.state.lastActiveDate).toBe('2026-01-01');
    store.markActive('2026-01-02');
    expect(store.state.lastActiveDate).toBe('2026-01-02');
  });

  it('reset 清空状态', () => {
    const store = useDailyPlanStore();
    store.completeToday([roots[0]]);
    store.reset();
    expect(store.state.completedRootIds).toEqual([]);
  });
});
