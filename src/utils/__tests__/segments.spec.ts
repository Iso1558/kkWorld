import { describe, expect, it } from 'vitest';
import { canSplitWord, segmentsJoinToWord } from '../segments';
import type { WordSegment } from '@/types/dictionary';

const segments: WordSegment[] = [
  { text: 'activ', kind: 'root', meaning: '行动' },
  { text: 'ity', kind: 'suffix', meaning: '名词后缀' },
];

describe('segmentsJoinToWord', () => {
  it('按序拼接等于原词（大小写不敏感）', () => {
    expect(segmentsJoinToWord('activity', segments)).toBe(true);
    expect(segmentsJoinToWord('Activity', segments)).toBe(true);
  });

  it('拼接不等于原词时返回 false', () => {
    expect(segmentsJoinToWord('activate', segments)).toBe(false);
  });

  it('空片段数组只对空词成立', () => {
    expect(segmentsJoinToWord('', [])).toBe(true);
    expect(segmentsJoinToWord('activity', [])).toBe(false);
  });
});

describe('canSplitWord', () => {
  it('>=2 个片段且能拼回原词才可切词', () => {
    expect(canSplitWord('activity', segments)).toBe(true);
  });

  it('缺省 segments 不可切词', () => {
    expect(canSplitWord('agent', undefined)).toBe(false);
  });

  it('单片段不可切词', () => {
    expect(canSplitWord('act', [{ text: 'act', kind: 'root' }])).toBe(false);
  });

  it('片段无法拼回原词时不可切词', () => {
    expect(
      canSplitWord('activity', [
        { text: 'activ', kind: 'root' },
        { text: 'ty', kind: 'suffix' },
      ]),
    ).toBe(false);
  });
});
