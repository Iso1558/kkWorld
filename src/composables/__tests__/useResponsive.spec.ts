import { describe, expect, it } from 'vitest';
import { isMobileWidth, MOBILE_BREAKPOINT } from '../useResponsive';

describe('isMobileWidth 断点判断', () => {
  it('小于 768px 为移动端', () => {
    expect(isMobileWidth(0)).toBe(true);
    expect(isMobileWidth(375)).toBe(true);
    expect(isMobileWidth(MOBILE_BREAKPOINT - 1)).toBe(true);
  });

  it('等于/大于 768px 为桌面', () => {
    expect(isMobileWidth(MOBILE_BREAKPOINT)).toBe(false);
    expect(isMobileWidth(1024)).toBe(false);
  });

  it('负宽度视为移动端', () => {
    expect(isMobileWidth(-1)).toBe(true);
  });
});
