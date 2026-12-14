/**
 * 艾宾浩斯复习 store（二期-07）。
 *
 * 持有复习记录（以词根为单位），封装入队/评分/到期查询，持久化 `raa:review`。
 * 调度算法下沉 reviewScheduler 纯函数。
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { storage } from '@/services/storageService';
import { schedulePush } from '@/services/syncTrigger';
import { scheduleReview, dueRecords } from '@/services/reviewScheduler';
import type { ReviewRecord, ReviewGrade } from '@/types/dictionary';

const STORAGE_KEY = 'raa:review';

/** 读取本地复习记录并做形状校验 */
function loadRecords(): ReviewRecord[] {
  const stored = storage.get<ReviewRecord[] | null>(STORAGE_KEY, null);
  if (!Array.isArray(stored)) return [];
  return stored.filter(
    (r): r is ReviewRecord =>
      typeof r === 'object' &&
      r !== null &&
      typeof r.rootId === 'string' &&
      typeof r.level === 'number' &&
      typeof r.nextReviewAt === 'number',
  );
}

export const useReviewStore = defineStore('review', () => {
  const records = ref<ReviewRecord[]>(loadRecords());

  function persist(): void {
    storage.set(STORAGE_KEY, records.value);
    schedulePush();
  }

  /** 将词根加入复习队列（完成带背时调用）。已存在则忽略，首次 nextReviewAt = now（立即可复习） */
  function enqueueRoot(rootId: string, now: number): void {
    if (records.value.some((r) => r.rootId === rootId)) return;
    records.value = [
      ...records.value,
      { rootId, level: 0, nextReviewAt: now, lastReviewedAt: 0, history: [] },
    ];
    persist();
  }

  /** 对某词根评分，按遗忘曲线更新记录 */
  function review(rootId: string, grade: ReviewGrade, now: number): void {
    const idx = records.value.findIndex((r) => r.rootId === rootId);
    if (idx === -1) return;
    const next = scheduleReview(rootId, grade, now, records.value[idx]);
    const updated = [...records.value];
    updated[idx] = next;
    records.value = updated;
    persist();
  }

  /** 返回到期词根的 id 列表（按 nextReviewAt 升序） */
  function dueRootIds(now: number): string[] {
    return dueRecords(records.value, now)
      .sort((a, b) => a.nextReviewAt - b.nextReviewAt)
      .map((r) => r.rootId);
  }

  /** 到期词根数量（导航角标用） */
  function dueCount(now: number): number {
    return dueRecords(records.value, now).length;
  }

  function reset(): void {
    records.value = [];
    storage.remove(STORAGE_KEY);
  }

  return { records, enqueueRoot, review, dueRootIds, dueCount, reset };
});
