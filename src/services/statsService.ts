/**
 * 学习进度统计聚合（架构 §4.5 / §10，纯函数）。
 *
 * 输入各 store 已落盘的数据（completionLog / 复习记录 / 自测成绩 / 词根），
 * 输出图表所需的结构化数据。不依赖 Vue/reactivity/组件/store。
 *
 * 本文件属于 services 层。
 */
import { todayStr } from '@/utils/date';
import type {
  CompletionLogEntry,
  DailyProgressPoint,
  QuizScoreRecord,
  ReviewRecord,
  Root,
} from '@/types/dictionary';

/** 复习遗忘曲线档位总数（0..7） */
export const REVIEW_LEVELS = 8;

/** 学习天数：日志里去重后的日期数量 */
export function computeStudyDays(log: CompletionLogEntry[]): number {
  return new Set(log.map((entry) => entry.date)).size;
}

/**
 * 每日学习曲线：按日期升序，逐日累计完成词根数，补齐中间空白日。
 * 输入日志可能乱序，输出保证按日期升序、无日期空洞。
 */
export function buildDailyProgress(log: CompletionLogEntry[]): DailyProgressPoint[] {
  if (log.length === 0) {
    return [];
  }

  // 按日期聚合当日新增词根数
  const byDate = new Map<string, number>();
  for (const entry of log) {
    byDate.set(entry.date, (byDate.get(entry.date) ?? 0) + entry.rootIds.length);
  }

  // 取日期范围（YYYY-MM-DD 可直接字符串比较）
  const dates = [...byDate.keys()].sort();
  const start = dates[0];
  const end = dates[dates.length - 1];

  const points: DailyProgressPoint[] = [];
  let cumulative = 0;
  let cursor = new Date(`${start}T00:00:00`);

  while (true) {
    const date = todayStr(cursor);
    const newRoots = byDate.get(date) ?? 0;
    cumulative += newRoots;
    points.push({ date, newRoots, cumulativeRoots: cumulative });
    if (date >= end) {
      break;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return points;
}

/** 已掌握单词数：已完成词根集合下的单词总数 */
export function computeMasteredWords(roots: Root[], completedRootIds: string[]): number {
  const done = new Set(completedRootIds);
  return roots
    .filter((root) => done.has(root.id))
    .reduce((sum, root) => sum + root.words.length, 0);
}

/** 自测正确率：累计答对数 / 累计题数（0..1） */
export function computeQuizAccuracy(records: QuizScoreRecord[]): number {
  if (records.length === 0) {
    return 0;
  }
  const correct = records.reduce((sum, r) => sum + r.correct, 0);
  const total = records.reduce((sum, r) => sum + r.total, 0);
  return total === 0 ? 0 : correct / total;
}

/** 复习记录分布：总量 + 各档位数量（byLevel 长度固定为 REVIEW_LEVELS） */
export function computeReviewDistribution(records: ReviewRecord[]): {
  total: number;
  byLevel: number[];
} {
  const byLevel = new Array<number>(REVIEW_LEVELS).fill(0);
  for (const record of records) {
    const level = Math.min(Math.max(record.level, 0), REVIEW_LEVELS - 1);
    byLevel[level] += 1;
  }
  return { total: records.length, byLevel };
}
