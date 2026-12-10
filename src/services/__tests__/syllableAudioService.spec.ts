import { describe, expect, it } from 'vitest';
import {
  estimateSyllableTimes,
  phoneWeight,
  isVowelPhone,
} from '../syllableAudioService';

describe('phoneWeight / isVowelPhone', () => {
  it('识别元音与辅音', () => {
    expect(isVowelPhone('UW0')).toBe(true);
    expect(isVowelPhone('EH1')).toBe(true);
    expect(isVowelPhone('T')).toBe(false);
    expect(isVowelPhone('N')).toBe(false);
  });

  it('重音标记影响权重：主重音 > 次重音 > 弱读 > 辅音', () => {
    const primary = phoneWeight('EH1');
    const secondary = phoneWeight('IH2');
    const unstressed = phoneWeight('AH0');
    const consonant = phoneWeight('T');
    expect(primary).toBeGreaterThan(secondary);
    expect(secondary).toBeGreaterThan(unstressed);
    expect(unstressed).toBeGreaterThan(consonant);
  });
});

describe('estimateSyllableTimes', () => {
  it('utensil 三音节时间区间单调递增且覆盖整个发音区', () => {
    const phones = ['Y', 'UW0', 'T', 'EH1', 'N', 'S', 'AH0', 'L'];
    const syllablePhones = [[0, 1], [2, 3, 4], [5, 6, 7]];
    const times = estimateSyllableTimes(phones, syllablePhones);

    expect(times).toHaveLength(3);
    // 单调递增
    expect(times[0].start).toBeGreaterThanOrEqual(0);
    expect(times[0].end).toBeGreaterThan(times[0].start);
    expect(times[1].start).toBeCloseTo(times[0].end, 10);
    expect(times[1].end).toBeGreaterThan(times[1].start);
    expect(times[2].start).toBeCloseTo(times[1].end, 10);
    // 首段从 padding 后开始，末段在 padding 前结束
    expect(times[0].start).toBeGreaterThan(0);
    expect(times[2].end).toBeLessThan(1);
  });

  it('重读音节分配的时长占比更大', () => {
    // 构造两个音节：音节 A 元音主重音，音节 B 元音弱读
    const phones = ['AA1', 'T', 'AH0'];
    const syllablePhones = [[0, 1], [2]];
    const times = estimateSyllableTimes(phones, syllablePhones);
    const durA = times[0].end - times[0].start;
    const durB = times[1].end - times[1].start;
    expect(durA).toBeGreaterThan(durB);
  });

  it('空输入返回空数组', () => {
    expect(estimateSyllableTimes([], [])).toEqual([]);
  });
});
