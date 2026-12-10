/**
 * 艾宾浩斯遗忘曲线调度（纯函数，二期-07 复习）。
 *
 * 以「词根」为复习单位，按遗忘曲线安排下次复习时间：
 *   - 档位 level 0..7，对应递增间隔（天）；
 *   - 自评三档：记得(good)升档、模糊(fuzzy)保档、忘记(again)归零；
 *   - 下次复习时间 = 当前时间 + 新档位对应的间隔。
 *
 * 本文件属于 services 层：不依赖 Vue/reactivity/组件/store，纯算法可单测。
 */
import type { ReviewRecord, ReviewGrade } from '@/types/dictionary';

/** 遗忘曲线间隔（天），下标 = 档位 level。档位 N 的复习间隔 = 第 N 档到第 N+1 档之间 */
export const INTERVALS_DAYS: readonly number[] = [0, 1, 2, 4, 7, 15, 30, 60, 90];

/** 一天毫秒数 */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 根据自评档位计算新的遗忘曲线档位。
 *
 * @param level 当前档位（0..7）
 * @param grade 自评：记得/模糊/忘记
 * @returns 新档位（0..7）
 */
export function nextLevelFor(level: number, grade: ReviewGrade): number {
  const clamped = Math.max(0, Math.min(7, level));
  if (grade === 'good') {
    return Math.min(7, clamped + 1);
  }
  if (grade === 'fuzzy') {
    return clamped;
  }
  // again：忘记，归零
  return 0;
}

/**
 * 计算一次复习后的记录（纯函数，不修改入参）。
 *
 * @param rootId 词根 id
 * @param grade 本次自评档位
 * @param now 当前时间戳（毫秒，可注入便于测试）
 * @param prev 该词根此前的复习记录（首次复习传 undefined）
 * @returns 新的复习记录
 */
export function scheduleReview(
  rootId: string,
  grade: ReviewGrade,
  now: number,
  prev?: ReviewRecord,
): ReviewRecord {
  const prevLevel = prev ? Math.max(0, Math.min(7, prev.level)) : 0;
  const level = nextLevelFor(prevLevel, grade);
  // 下次复习间隔：新档位对应的间隔（档位 N -> 间隔取 INTERVALS_DAYS[level]，
  // 但 level 0 时至少 1 天，避免同天反复）
  const intervalDays = Math.max(1, INTERVALS_DAYS[level] ?? 1);
  const nextReviewAt = now + intervalDays * DAY_MS;

  return {
    rootId,
    level,
    nextReviewAt,
    lastReviewedAt: now,
    history: [...(prev?.history ?? []), { at: now, grade }],
  };
}

/**
 * 判断一条复习记录是否已到期（下次复习时间 <= 当前时间）。
 */
export function isDue(record: ReviewRecord, now: number): boolean {
  return record.nextReviewAt <= now;
}

/**
 * 从记录列表中过滤出已到期的记录。
 */
export function dueRecords(records: ReviewRecord[], now: number): ReviewRecord[] {
  return records.filter((r) => isDue(r, now));
}
