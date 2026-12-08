/**
 * 深浅主题切换（架构 §7.2）。
 *
 * 读 settings store，apply(theme) 写 document.documentElement.dataset.theme 并持久化，
 * toggle() 切换。主题决策抽成可测的纯函数，composable 只做连接。
 */
import { computed, onMounted } from 'vue';
import { useSettingsStore } from '@/stores/settings';
import type { Theme } from '@/types/dictionary';

/** 可注入的主题挂载目标（脱离 DOM 便于单测） */
export interface ThemeTarget {
  dataset: Record<string, string | undefined>;
}

/** 纯函数：计算切换后的主题 */
export function nextTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}

/** 纯函数：将主题写入目标元素的 data-theme 属性 */
export function applyThemeToElement(target: ThemeTarget, theme: Theme): void {
  target.dataset.theme = theme;
}

export function useTheme() {
  const settings = useSettingsStore();

  function apply(theme: Theme): void {
    applyThemeToElement(document.documentElement, theme);
    settings.setTheme(theme);
  }

  // 启动即恢复上次主题（防闪白由 index.html 内联脚本在挂载前处理）
  onMounted(() => apply(settings.theme));

  return {
    theme: computed(() => settings.theme),
    apply,
    toggle: () => apply(nextTheme(settings.theme)),
  };
}
