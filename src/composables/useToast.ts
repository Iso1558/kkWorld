/**
 * 轻提示（Toast）全局状态（供 AppToast 与其他组件共享）。
 *
 * 采用模块级响应式单例：任意组件调用 show() 弹出消息，AppToast 读取 state 渲染。
 * 属于 composables 层：仅连接 UI 需求与响应式状态，无业务算法、无持久化。
 */
import { ref } from 'vue';

export type ToastType = 'info' | 'success' | 'error';

export interface ToastState {
  message: string;
  type: ToastType;
  visible: boolean;
}

/** 默认展示时长（毫秒） */
const DEFAULT_DURATION = 3000;

const state = ref<ToastState>({ message: '', type: 'info', visible: false });
let hideTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * 全局 Toast 组合式函数。
 *
 * 多次调用返回同一份共享状态，保证全局只有一个 Toast 实例。
 */
export function useToast() {
  /**
   * 弹出提示，重复调用会重置计时并覆盖当前消息。
   *
   * @param message 提示文案
   * @param type 提示类型，默认 'info'
   * @param duration 展示时长（毫秒），默认 3000
   */
  function show(message: string, type: ToastType = 'info', duration = DEFAULT_DURATION): void {
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
    }
    state.value = { message, type, visible: true };
    hideTimer = setTimeout(() => {
      state.value = { ...state.value, visible: false };
      hideTimer = null;
    }, duration);
  }

  /** 立即隐藏提示 */
  function hide(): void {
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    state.value = { ...state.value, visible: false };
  }

  return { state, show, hide };
}
