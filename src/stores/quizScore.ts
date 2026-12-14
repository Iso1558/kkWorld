/**
 * 自测成绩 store（二期统计）。
 *
 * 持久化 `raa:quiz`（QuizScoreRecord = { at, correct, total }），
 * 每轮自测结算时追加一条，供进度页展示自测正确率。
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { storage } from '@/services/storageService';
import { schedulePush } from '@/services/syncTrigger';
import type { QuizScoreRecord } from '@/types/dictionary';

const STORAGE_KEY = 'raa:quiz';

/** 读取本地成绩并做形状校验，按时间升序返回 */
function loadRecords(): QuizScoreRecord[] {
  const stored = storage.get<QuizScoreRecord[] | null>(STORAGE_KEY, null);
  if (!Array.isArray(stored)) {
    return [];
  }
  return stored
    .filter(
      (r): r is QuizScoreRecord =>
        typeof r === 'object' &&
        r !== null &&
        typeof r.at === 'number' &&
        typeof r.correct === 'number' &&
        typeof r.total === 'number',
    )
    .sort((a, b) => a.at - b.at);
}

export const useQuizScoreStore = defineStore('quizScore', () => {
  const records = ref<QuizScoreRecord[]>(loadRecords());

  function persist(): void {
    storage.set(STORAGE_KEY, records.value);
    schedulePush();
  }

  /** 追加一轮成绩（at 取当前时间），保持时间升序 */
  function add(correct: number, total: number): void {
    records.value = [...records.value, { at: Date.now(), correct, total }].sort(
      (a, b) => a.at - b.at,
    );
    persist();
  }

  function reset(): void {
    records.value = [];
    storage.remove(STORAGE_KEY);
  }

  return { records, add, reset };
});
