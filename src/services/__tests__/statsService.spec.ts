import { describe, it, expect } from 'vitest';
import {
  buildDailyProgress,
  computeStudyDays,
  computeMasteredWords,
  computeQuizAccuracy,
  computeReviewDistribution,
} from '@/services/statsService';
import type {
  CompletionLogEntry,
  ReviewRecord,
  QuizScoreRecord,
  Root,
} from '@/types/dictionary';

describe('computeStudyDays', () => {
  it('空日志返回 0 天', () => {
    expect(computeStudyDays([])).toBe(0);
  });

  it('按去重日期计算学习天数', () => {
    const log: CompletionLogEntry[] = [
      { date: '2026-12-01', rootIds: ['a', 'b'] },
      { date: '2026-12-01', rootIds: ['c'] },
      { date: '2026-12-02', rootIds: ['d'] },
    ];
    expect(computeStudyDays(log)).toBe(2);
  });
});

describe('buildDailyProgress', () => {
  it('空日志返回空曲线', () => {
    expect(buildDailyProgress([])).toEqual([]);
  });

  it('按日期累计词根数，跨天连续', () => {
    const log: CompletionLogEntry[] = [
      { date: '2026-12-01', rootIds: ['a', 'b'] },
      { date: '2026-12-03', rootIds: ['c'] },
    ];
    const points = buildDailyProgress(log);
    expect(points).toHaveLength(3); // 12-01 / 12-02 / 12-03
    expect(points[0]).toEqual({ date: '2026-12-01', newRoots: 2, cumulativeRoots: 2 });
    expect(points[1]).toEqual({ date: '2026-12-02', newRoots: 0, cumulativeRoots: 2 });
    expect(points[2]).toEqual({ date: '2026-12-03', newRoots: 1, cumulativeRoots: 3 });
  });

  it('同日多条日志合并当日新增', () => {
    const log: CompletionLogEntry[] = [
      { date: '2026-12-01', rootIds: ['a'] },
      { date: '2026-12-01', rootIds: ['b', 'c'] },
    ];
    const points = buildDailyProgress(log);
    expect(points).toHaveLength(1);
    expect(points[0].newRoots).toBe(3);
    expect(points[0].cumulativeRoots).toBe(3);
  });
});

describe('computeMasteredWords', () => {
  it('空已完成集合返回 0', () => {
    expect(computeMasteredWords([], [])).toBe(0);
  });

  it('统计已完成词根下的单词总数', () => {
    const roots: Root[] = [
      { id: 'r1', root: 'act', meaning: '', etymology: '', variants: [], words: [makeWord('w1'), makeWord('w2')] },
      { id: 'r2', root: 'ag', meaning: '', etymology: '', variants: [], words: [makeWord('w3')] },
    ];
    expect(computeMasteredWords(roots, ['r1', 'r2'])).toBe(3);
    expect(computeMasteredWords(roots, ['r1'])).toBe(2);
  });
});

describe('computeQuizAccuracy', () => {
  it('空记录返回 0', () => {
    expect(computeQuizAccuracy([])).toBe(0);
  });

  it('按总答对/总题数计算正确率', () => {
    const records: QuizScoreRecord[] = [
      { at: 1, correct: 8, total: 10 },
      { at: 2, correct: 5, total: 10 },
    ];
    expect(computeQuizAccuracy(records)).toBe(0.65);
  });
});

describe('computeReviewDistribution', () => {
  it('空记录返回全零分布', () => {
    const d = computeReviewDistribution([]);
    expect(d.total).toBe(0);
    expect(d.byLevel).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('按档位统计复习记录', () => {
    const records: ReviewRecord[] = [
      makeReview('r1', 0),
      makeReview('r2', 3),
      makeReview('r3', 3),
      makeReview('r4', 7),
    ];
    const d = computeReviewDistribution(records);
    expect(d.total).toBe(4);
    expect(d.byLevel).toEqual([1, 0, 0, 2, 0, 0, 0, 1]);
  });
});

function makeWord(id: string) {
  return {
    id,
    word: id,
    phonetic: '',
    pos: '',
    meaning: '',
    breakdown: '',
    mnemonic: '',
    collocations: [],
    exampleSentence: '',
    exampleSource: '',
    notes: '',
  };
}

function makeReview(rootId: string, level: number): ReviewRecord {
  return { rootId, level, nextReviewAt: 0, lastReviewedAt: 0, history: [] };
}
