import { describe, expect, it } from 'vitest';
import { useProgressStats } from '@/composables/useProgressStats';
import type { Root, Word } from '@/types/dictionary';

function word(id: string): Word {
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

function root(id: string, count: number): Root {
  const words = Array.from({ length: count }, (_, i) => word(`${id}${i + 1}`));
  return { id, root: id, meaning: '', etymology: '', variants: [], words };
}

describe('useProgressStats', () => {
  it('按 store 数据聚合概览指标与图表数据', () => {
    const log = [
      { date: '2026-12-14', rootIds: ['r1'] },
      { date: '2026-12-15', rootIds: ['r2', 'r3'] },
    ];
    const roots = [root('r1', 1), root('r2', 2), root('r3', 3)];

    const {
      studyDays,
      masteredRoots,
      masteredWords,
      quizAccuracy,
      dailyProgress,
      reviewDist,
    } = useProgressStats({
      completionLog: () => log,
      completedRootIds: () => ['r1', 'r2'],
      allRoots: () => roots,
      isReady: () => true,
      quizRecords: () => [{ at: 1, correct: 3, total: 4 }],
      reviewRecords: () => [
        { rootId: 'r1', level: 1, nextReviewAt: 1, lastReviewedAt: 0, history: [] },
      ],
    });

    expect(studyDays.value).toBe(2);
    expect(masteredRoots.value).toBe(2);
    expect(masteredWords.value).toBe(3); // r1(1) + r2(2)
    expect(quizAccuracy.value).toBeCloseTo(0.75);
    expect(dailyProgress.value).toHaveLength(2);
    expect(dailyProgress.value[1]?.cumulativeRoots).toBe(3);
    expect(reviewDist.value.total).toBe(1);
    expect(reviewDist.value.byLevel[1]).toBe(1);
  });

  it('词典未就绪时掌握单词数为 0，其余统计不受影响', () => {
    const log = [{ date: '2026-12-15', rootIds: ['r1'] }];
    const { masteredWords, studyDays } = useProgressStats({
      completionLog: () => log,
      completedRootIds: () => ['r1'],
      allRoots: () => [root('r1', 5)],
      isReady: () => false,
      quizRecords: () => [],
      reviewRecords: () => [],
    });

    expect(masteredWords.value).toBe(0);
    expect(studyDays.value).toBe(1);
  });
});
