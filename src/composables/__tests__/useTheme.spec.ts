import { describe, expect, it } from 'vitest';
import { applyThemeToElement, nextTheme } from '../useTheme';
import type { ThemeTarget } from '../useTheme';

describe('nextTheme', () => {
  it('dark 切换为 light', () => {
    expect(nextTheme('dark')).toBe('light');
  });

  it('light 切换为 dark', () => {
    expect(nextTheme('light')).toBe('dark');
  });
});

describe('applyThemeToElement', () => {
  it('将主题写入目标元素 data-theme', () => {
    const target: ThemeTarget = { dataset: {} };
    applyThemeToElement(target, 'light');
    expect(target.dataset.theme).toBe('light');

    applyThemeToElement(target, 'dark');
    expect(target.dataset.theme).toBe('dark');
  });
});
