import { describe, expect, it } from 'vitest';
import { normalize } from '../normalize';

describe('normalize', () => {
  it('统一大小写与去符号：Spect / spect- / SPECT → spect', () => {
    expect(normalize('Spect')).toBe('spect');
    expect(normalize('spect-')).toBe('spect');
    expect(normalize('SPECT')).toBe('spect');
  });

  it('去除斜杠：act/ag → actag', () => {
    expect(normalize('act/ag')).toBe('actag');
  });

  it('去除括号与连字符：hyster(o)- → hystero', () => {
    expect(normalize('hyster(o)-')).toBe('hystero');
  });

  it('空串 → 空串', () => {
    expect(normalize('')).toBe('');
  });

  it('去除空格与混合符号', () => {
    expect(normalize(' act / AG ')).toBe('actag');
  });
});
