/**
 * 响应式断点探测（架构 §7.3）：<768px 视为移动端。
 *
 * 断点判断抽成纯函数 isMobileWidth，composable 监听 matchMedia（回退 resize），
 * 返回 isMobile 响应式布尔。
 */
import { onUnmounted, ref } from 'vue';
import type { Ref } from 'vue';

/** 移动端断点：<768px */
export const MOBILE_BREAKPOINT = 768;

/** 纯函数：判断宽度是否属于移动端（<768px） */
export function isMobileWidth(width: number): boolean {
  return width < MOBILE_BREAKPOINT;
}

export function useResponsive(win: Window = window): { isMobile: Ref<boolean> } {
  const isMobile = ref(isMobileWidth(win.innerWidth));

  function onChange(): void {
    isMobile.value = isMobileWidth(win.innerWidth);
  }

  let cleanup: (() => void) | null = null;
  const mql =
    typeof win.matchMedia === 'function'
      ? win.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
      : null;

  if (mql && typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onChange);
    cleanup = () => mql.removeEventListener('change', onChange);
  } else {
    // 旧环境回退：监听 window resize
    win.addEventListener('resize', onChange);
    cleanup = () => win.removeEventListener('resize', onChange);
  }

  onUnmounted(() => {
    if (cleanup) {
      cleanup();
    }
  });

  return { isMobile };
}
