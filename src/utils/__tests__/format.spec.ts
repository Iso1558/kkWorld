import { describe, expect, it } from 'vitest';
import { formatFavoriteTime, formatWordCount, joinVariants } from '../format';

describe('joinVariants', () => {
  it('空数组返回空字符串', () => {
    expect(joinVariants([])).toBe('');
  });

  it('单个变体原样返回', () => {
    expect(joinVariants(['act'])).toBe('act');
  });

  it('多个变体用 " / " 连接', () => {
    expect(joinVariants(['act', 'ag', 'ig'])).toBe('act / ag / ig');
  });
});

describe('formatWordCount', () => {
  it('常规数量', () => {
    expect(formatWordCount(0)).toBe('0 词');
    expect(formatWordCount(1)).toBe('1 词');
    expect(formatWordCount(148)).toBe('148 词');
  });

  it('负数与非法值归零', () => {
    expect(formatWordCount(-3)).toBe('0 词');
    expect(formatWordCount(Number.NaN)).toBe('0 词');
    expect(formatWordCount(Number.POSITIVE_INFINITY)).toBe('0 词');
  });

  it('小数向下取整', () => {
    expect(formatWordCount(3.9)).toBe('3 词');
  });
});

describe('formatFavoriteTime', () => {
  const now = new Date(2024, 5, 15, 12, 0, 0).getTime();

  it('一分钟内（含未来时间戳）为刚刚', () => {
    expect(formatFavoriteTime(now, now)).toBe('刚刚');
    expect(formatFavoriteTime(now - 1000, now)).toBe('刚刚');
    expect(formatFavoriteTime(now + 5000, now)).toBe('刚刚');
  });

  it('分钟前', () => {
    expect(formatFavoriteTime(now - 5 * 60_000, now)).toBe('5 分钟前');
  });

  it('小时前', () => {
    expect(formatFavoriteTime(now - 3 * 60 * 60_000, now)).toBe('3 小时前');
  });

  it('天前', () => {
    expect(formatFavoriteTime(now - 2 * 24 * 60 * 60_000, now)).toBe('2 天前');
  });

  it('超过 30 天回退为本地日期 YYYY-MM-DD', () => {
    const ts = new Date(2024, 1, 2).getTime();
    expect(formatFavoriteTime(ts, now)).toBe('2024-02-02');
  });
});
