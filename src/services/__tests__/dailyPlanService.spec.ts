import { describe, expect, it } from 'vitest';
import { completeToday, getTodayLearnedRootIds, getTodayRoots } from '../dailyPlanService';
import { todayStr } from '@/utils/date';
import type { DailyPlanState, Root } from '@/types/dictionary';

function makeRoot(id: string, root: string): Root {
  return { id, root, meaning: '', etymology: '', variants: [], words: [] };
}

function makeState(overrides: Partial<DailyPlanState> = {}): DailyPlanState {
  return { completedRootIds: [], completionLog: [], lastActiveDate: '', ...overrides };
}

const roots: Root[] = [
  makeRoot('r1', 'act'),
  makeRoot('r2', 'bell'),
  makeRoot('r3', 'spect'),
  makeRoot('r4', 'acu'),
];

describe('getTodayRoots', () => {
  it('空词根返回空', () => {
    expect(getTodayRoots([], makeState(), 3)).toEqual([]);
  });

  it('已完成全部返回空', () => {
    const state = makeState({ completedRootIds: ['r1', 'r2', 'r3', 'r4'] });
    expect(getTodayRoots(roots, state, 3)).toEqual([]);
  });

  it('跨天不吞批次：按 pending 顺序取前 N，不因日期跳过', () => {
    const state = makeState({ completedRootIds: ['r1'], lastActiveDate: '2020-01-01' });
    expect(getTodayRoots(roots, state, 3)).toEqual([roots[1], roots[2], roots[3]]);
    // 纯函数不改动传入 state
    expect(state.completedRootIds).toEqual(['r1']);
    expect(state.lastActiveDate).toBe('2020-01-01');
  });

  it('改 dailyCount 不重算历史：仅按新数量截取剩余 pending', () => {
    const state = makeState({ completedRootIds: ['r1', 'r2'] });
    expect(getTodayRoots(roots, state, 1)).toEqual([roots[2]]);
    expect(getTodayRoots(roots, state, 5)).toEqual([roots[2], roots[3]]);
  });

  it('保持 allRoots 原始顺序', () => {
    const state = makeState({ completedRootIds: ['r2'] });
    expect(getTodayRoots(roots, state, 2)).toEqual([roots[0], roots[2]]);
  });

  it('dailyCount 为 0 或负数返回空', () => {
    expect(getTodayRoots(roots, makeState(), 0)).toEqual([]);
    expect(getTodayRoots(roots, makeState(), -1)).toEqual([]);
  });
});

describe('completeToday', () => {
  it('累积 completedRootIds 并落一条完成日志', () => {
    const state = makeState({ completedRootIds: ['r1'] });
    const next = completeToday([roots[1], roots[2]], state);

    expect(next.completedRootIds).toEqual(['r1', 'r2', 'r3']);
    expect(next.completionLog).toHaveLength(1);
    expect(next.completionLog[0]).toEqual({ date: todayStr(), rootIds: ['r2', 'r3'] });
    expect(next.lastActiveDate).toBe(todayStr());
    // 原 state 不被修改（纯函数）
    expect(state.completedRootIds).toEqual(['r1']);
    expect(state.completionLog).toEqual([]);
  });

  it('空批次为 no-op：不追加空日志', () => {
    const state = makeState();
    const next = completeToday([], state);
    expect(next).toEqual(state);
  });

  it('多次完成追加多条日志', () => {
    const first = completeToday([roots[0]], makeState());
    const second = completeToday([roots[1]], first);
    expect(second.completedRootIds).toEqual(['r1', 'r2']);
    expect(second.completionLog).toHaveLength(2);
    expect(second.completionLog[1].rootIds).toEqual(['r2']);
  });
});

describe('getTodayLearnedRootIds', () => {
  it('空日志返回空', () => {
    expect(getTodayLearnedRootIds(makeState())).toEqual([]);
  });

  it('仅合并今天的日志，忽略历史日期', () => {
    const state = makeState({
      completionLog: [
        { date: '2026-01-01', rootIds: ['r1', 'r2'] },
        { date: todayStr(), rootIds: ['r3', 'r4'] },
      ],
    });
    expect(getTodayLearnedRootIds(state)).toEqual(['r3', 'r4']);
  });

  it('多批次今日日志合并并去重，保持首次出现顺序', () => {
    const state = makeState({
      completionLog: [
        { date: todayStr(), rootIds: ['r1', 'r2'] },
        { date: todayStr(), rootIds: ['r2', 'r3'] },
      ],
    });
    expect(getTodayLearnedRootIds(state)).toEqual(['r1', 'r2', 'r3']);
  });

  it('可注入目标日期', () => {
    const state = makeState({
      completionLog: [{ date: '2026-01-02', rootIds: ['r1'] }],
    });
    expect(getTodayLearnedRootIds(state, '2026-01-02')).toEqual(['r1']);
    expect(getTodayLearnedRootIds(state, '2026-01-03')).toEqual([]);
  });
});
