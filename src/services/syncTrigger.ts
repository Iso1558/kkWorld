/**
 * 写时同步触发器（防抖）。
 *
 * 各业务 store 在本地数据落盘后调用 `schedulePush()`；本模块做防抖合并，
 * 登录态下延迟推送云端（last-write-wins）。未登录时静默忽略。
 *
 * 设计：独立于 storageService，避免分层反向依赖；store → 本模块 → syncService。
 */
import { isSignedIn, pushSnapshot } from '@/services/syncService';

let timer: ReturnType<typeof setTimeout> | null = null;
let pushing = false;

/** 防抖时长（毫秒）：合并短时间内连续写入 */
const DEBOUNCE_MS = 1500;

/** 延迟推送：连续写入合并成一次云端上传 */
export function schedulePush(): void {
  if (timer) {
    clearTimeout(timer);
  }
  timer = setTimeout(() => {
    timer = null;
    void doPush();
  }, DEBOUNCE_MS);
}

async function doPush(): Promise<void> {
  if (pushing) {
    return;
  }
  // 未登录不推送（本地缓存仍有效，登录后 syncOnLogin 会统一同步）
  if (!(await isSignedIn())) {
    return;
  }
  pushing = true;
  try {
    await pushSnapshot();
  } catch {
    // 推送失败静默：本地缓存仍是事实来源，下次登录/写入会重试
  } finally {
    pushing = false;
  }
}
