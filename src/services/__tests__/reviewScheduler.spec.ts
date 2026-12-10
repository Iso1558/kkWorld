import { describe, expect, it } from 'vitest';
import {
  INTERVALS_DAYS,
  nextLevelFor,
  scheduleReview,
  isDue,
  dueRecords,
} from '../reviewScheduler';
import type { ReviewRecord } from '@/types/dictionary';

describe('nextLevelFor', () => {
  it('记得（good）：档位上升一级，封顶 7', () => {
    expect(nextLevelFor(0, 'good')).toBe(1);
    expect(nextLevelFor(3, 'good')).toBe(4);
    expect(nextLevelFor(7, 'good')).toBe(7);
  });

  it('模糊（fuzzy）：档位不变', () => {
    expect(nextLevelFor(2, 'fuzzy')).toBe(2);
    expect(nextLevelFor(5, 'fuzzy')).toBe(5);
  });

  it('忘记（again）：档位归零', () => {
    expect(nextLevelFor(4, 'again')).toBe(0);
    expect(nextLevelFor(0, 'again')).toBe(0);
  });
});

describe('scheduleReview', () => {
  const now = new Date('2026-12-10T12:00:00Z').getTime();

  it('首次复习（无记录）：level=0，下次 = 1 天后', () => {
    const result = scheduleReview('root_a', 'good', now);
    expect(result.rootId).toBe('root_a');
    expect(result.level).toBe(1);
    expect(result.nextReviewAt).toBe(now + INTERVALS_DAYS[1] * 86400_000);
    expect(result.history).toEqual([{ at: now, grade: 'good' }]);
  });

  it('带记录复习：根据 grade 调整 level，历史追加', () => {
    const prev: ReviewRecord = {
      rootId: 'root_a',
      level: 3,
      nextReviewAt: now + 1000,
      lastReviewedAt: now - 7 * 86400_000,
      history: [{ at: now - 7 * 86400_000, grade: 'good' }],
    };
    const result = scheduleReview('root_a', 'fuzzy', now, prev);
    expect(result.level).toBe(3); // fuzzy 不变
    expect(result.nextReviewAt).toBe(now + INTERVALS_DAYS[3] * 86400_000);
    expect(result.history).toHaveLength(2);
    expect(result.history[1]).toEqual({ at: now, grade: 'fuzzy' });
  });

  it('忘记（again）：level 归零，下次 = 1 天后', () => {
    const prev: ReviewRecord = {
      rootId: 'root_a',
      level: 5,
      nextReviewAt: now,
      lastReviewedAt: now,
      history: [],
    };
    const result = scheduleReview('root_a', 'again', now, prev);
    expect(result.level).toBe(0);
    expect(result.nextReviewAt).toBe(now + INTERVALS_DAYS[1] * 86400_000);
  });
});

describe('isDue / dueRecords', () => {
  const now = 1000000;
  it('isDue：nextReviewAt <= now 视为到期', () => {
    expect(isDue({ nextReviewAt: now } as ReviewRecord, now)).toBe(true);
    expect(isDue({ nextReviewAt: now - 1 } as ReviewRecord, now)).toBe(true);
    expect(isDue({ nextReviewAt: now + 1 } as ReviewRecord, now)).toBe(false);
  });

  it('dueRecords：过滤出到期记录', () => {
    const records: ReviewRecord[] = [
      { rootId: 'a', level: 1, nextReviewAt: now - 10, lastReviewedAt: 0, history: [] },
      { rootId: 'b', level: 2, nextReviewAt: now + 10, lastReviewedAt: 0, history: [] },
      { rootId: 'c', level: 0, nextReviewAt: now, lastReviewedAt: 0, history: [] },
    ];
    const due = dueRecords(records, now);
    expect(due.map((r) => r.rootId)).toEqual(['a', 'c']);
  });
});
