/**
 * 学习进度统计聚合（composables 层）。
 *
 * 编排各 store 的响应式数据，调用 statsService 纯函数派生概览指标与图表数据。
 * 组件不直接依赖 statsService，保持分层不可逆。
 */
import { computed } from 'vue';
import {
  buildDailyProgress,
  computeMasteredWords,
  computeQuizAccuracy,
  computeReviewDistribution,
  computeStudyDays,
} from '@/services/statsService';
import type { CompletionLogEntry, QuizScoreRecord, ReviewRecord, Root } from '@/types/dictionary';

export interface ProgressStatsInput {
  /** 完成日志（getter 动态读取，保证响应式） */
  completionLog: () => CompletionLogEntry[];
  /** 已学完的词根 id（getter） */
  completedRootIds: () => string[];
  /** 全量有序词根（getter，词典未就绪时返回空数组） */
  allRoots: () => Root[];
  /** 词典是否就绪（getter） */
  isReady: () => boolean;
  /** 自测成绩（getter） */
  quizRecords: () => QuizScoreRecord[];
  /** 复习记录（getter） */
  reviewRecords: () => ReviewRecord[];
}

export function useProgressStats(input: ProgressStatsInput) {
  const studyDays = computed(() => computeStudyDays(input.completionLog()));
  const masteredRoots = computed(() => input.completedRootIds().length);
  const masteredWords = computed(() =>
    input.isReady() ? computeMasteredWords(input.allRoots(), input.completedRootIds()) : 0,
  );
  const quizAccuracy = computed(() => computeQuizAccuracy(input.quizRecords()));
  const dailyProgress = computed(() => buildDailyProgress(input.completionLog()));
  const reviewDist = computed(() => computeReviewDistribution(input.reviewRecords()));

  return {
    studyDays,
    masteredRoots,
    masteredWords,
    quizAccuracy,
    dailyProgress,
    reviewDist,
  };
}
