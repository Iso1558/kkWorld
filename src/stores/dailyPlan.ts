/**
 * 每日带背进度 store（架构 §4.1 / §5）。
 *
 * 持有 DailyPlanState，封装 getTodayRoots/completeToday 并持久化 `raa:dailyPlan`。
 * 切分算法下沉 dailyPlanService 纯函数。
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { storage } from '@/services/storageService';
import { schedulePush } from '@/services/syncTrigger';
import {
  completeToday as computeCompleteToday,
  getTodayLearnedRootIds as computeTodayLearned,
  getTodayRoots as computeTodayRoots,
} from '@/services/dailyPlanService';
import type { DailyPlanState, Root } from '@/types/dictionary';

const STORAGE_KEY = 'raa:dailyPlan';

/** 读取本地状态并做形状校验，返回全新数组引用 */
function loadState(): DailyPlanState {
  const stored = storage.get<DailyPlanState | null>(STORAGE_KEY, null);
  return {
    completedRootIds: stored?.completedRootIds ? [...stored.completedRootIds] : [],
    completionLog: stored?.completionLog
      ? stored.completionLog.map((entry) => ({ date: entry.date, rootIds: [...entry.rootIds] }))
      : [],
    lastActiveDate: stored?.lastActiveDate ?? '',
  };
}

export const useDailyPlanStore = defineStore('dailyPlan', () => {
  const state = ref<DailyPlanState>(loadState());

  function persist(): void {
    storage.set(STORAGE_KEY, state.value);
    schedulePush();
  }

  function getTodayRoots(allRoots: Root[], dailyCount: number): Root[] {
    return computeTodayRoots(allRoots, state.value, dailyCount);
  }

  function completeToday(today: Root[]): void {
    state.value = computeCompleteToday(today, state.value);
    persist();
  }

  /** 今日累计已学词根 id（去重有序），完成页「复习今日词根」用 */
  function getTodayLearnedRootIds(): string[] {
    return computeTodayLearned(state.value);
  }

  /** 跨天仅更新日期标记，不吞未完成批次（架构 §4.1 规则 2） */
  function markActive(date: string): void {
    if (state.value.lastActiveDate !== date) {
      state.value = { ...state.value, lastActiveDate: date };
      persist();
    }
  }

  function reset(): void {
    state.value = { completedRootIds: [], completionLog: [], lastActiveDate: '' };
    storage.remove(STORAGE_KEY);
  }

  return { state, getTodayRoots, completeToday, getTodayLearnedRootIds, markActive, reset };
});
