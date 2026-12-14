/**
 * 每日带背切分算法（架构 §4.1，纯函数）。
 *
 * 思路：稳定有序全量序列 + 累积式完成游标。不按自然日强制跳词，
 * 「学完一批才推进一批」，错过某天不丢内容、不重复。
 *
 * 本文件属于 services 层：不依赖 Vue/reactivity/组件/store。
 */
import { todayStr } from '@/utils/date';
import type { DailyPlanState, Root } from '@/types/dictionary';

/**
 * 根据累积完成集合计算今日待背词根。
 *
 * @param allRoots   全量有序词根（dictionaryService.getAllRootsInOrder()）
 * @param state      带背状态（已学完词根 + 日志 + 最后活跃日期）
 * @param dailyCount 每日词根数
 * @returns 待背的下一批词根（保持 allRoots 顺序）
 */
export function getTodayRoots(
  allRoots: Root[],
  state: DailyPlanState,
  dailyCount: number,
): Root[] {
  const done = new Set(state.completedRootIds);
  const pending = allRoots.filter((root) => !done.has(root.id));
  return pending.slice(0, Math.max(0, dailyCount));
}

/**
 * 获取「今日累计已学」的词根 id（去重，保持首次出现顺序）。
 *
 * 完成页「复习今日词根」用：把 completionLog 中 date === 今天 的所有
 * 条目 rootIds 合并去重。注意只在用户点击「完成今日学习」时落日志，
 * 故这里统计的正是「点完成时累计」的语义（与需求一致）。
 *
 * @param state 当前带背状态
 * @param date  目标日期（可注入便于测试），默认 todayStr()
 * @returns 今日已学词根 id（去重有序）
 */
export function getTodayLearnedRootIds(state: DailyPlanState, date: string = todayStr()): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of state.completionLog) {
    if (entry.date !== date) continue;
    for (const id of entry.rootIds) {
      if (!seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
  }
  return result;
}

/**
 * 完成今日批次：累积到 completedRootIds 并落一条完成日志。
 *
 * @param today 本次完成的词根
 * @param state 当前带背状态
 * @returns 新状态（纯函数，不修改入参）
 */
export function completeToday(today: Root[], state: DailyPlanState): DailyPlanState {
  if (today.length === 0) {
    return { ...state };
  }
  const date = todayStr();
  const ids = today.map((root) => root.id);
  return {
    completedRootIds: [...state.completedRootIds, ...ids],
    completionLog: [...state.completionLog, { date, rootIds: ids }],
    lastActiveDate: date,
  };
}
