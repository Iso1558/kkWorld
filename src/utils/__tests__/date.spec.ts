import { describe, expect, it } from 'vitest';
import { todayStr } from '../date';

describe('todayStr', () => {
  it('使用本地时区格式化固定日期', () => {
    // 使用本地时区构造，避免 UTC 与本地时区歧义
    const date = new Date(2026, 0, 8); // 2026-01-08 本地时间
    expect(todayStr(date)).toBe('2026-01-08');
  });

  it('月份与日期补零', () => {
    expect(todayStr(new Date(2026, 11, 5))).toBe('2026-12-05');
    expect(todayStr(new Date(2026, 2, 9))).toBe('2026-03-09');
  });

  it('默认返回今天（本地时区）', () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    expect(todayStr()).toBe(`${y}-${m}-${d}`);
  });
});
