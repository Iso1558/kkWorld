import { describe, expect, it } from 'vitest';
import { ENCOURAGEMENTS, pickEncouragement } from '../encouragementService';

describe('pickEncouragement', () => {
  it('文案池非空', () => {
    expect(ENCOURAGEMENTS.length).toBeGreaterThan(0);
  });

  it('返回文案池中的某一条', () => {
    for (let i = 0; i < 50; i++) {
      expect(ENCOURAGEMENTS).toContain(pickEncouragement());
    }
  });

  it('random 注入时按索引取对应文案', () => {
    // random 返回 0 → idx 0；返回 0.999 → idx 最后一条
    expect(pickEncouragement(() => 0)).toBe(ENCOURAGEMENTS[0]);
    expect(pickEncouragement(() => 0.999)).toBe(ENCOURAGEMENTS[ENCOURAGEMENTS.length - 1]);
  });
});
