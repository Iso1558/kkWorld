/**
 * 登录态 store（微信扫码登录）。
 *
 * 封装 cloud.auth 的会话管理：读会话、发起微信登录、登出、订阅登录态变化。
 * 登录成功后触发一次云端同步（拉取合并 + 上传）。
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { cloud } from '@/services/cloudService';
import { syncOnLogin } from '@/services/syncService';
import type { CloudSession } from '@tencent-ai/workbuddy-cloud-sdk';

export const useAuthStore = defineStore('auth', () => {
  const session = ref<CloudSession | null>(null);
  const ready = ref(false);
  const busy = ref(false);
  const error = ref<string | null>(null);

  /** 登录态变化回调（SDK 会立即回放一次 INITIAL_SESSION） */
  let unsubscribe: (() => void) | null = null;

  /** 初始化：订阅登录态 + 恢复会话 */
  function init(): void {
    if (unsubscribe) {
      return; // 防重复订阅
    }
    unsubscribe = cloud.auth.onAuthStateChange((_event, s) => {
      session.value = s;
      ready.value = true;
    });
    // 主动拉一次，确保 ready 尽快就绪（onAuthStateChange 已回放 INITIAL_SESSION，这里兜底）
    void cloud.auth.getSession().then(({ data, error: e }) => {
      if (!e) {
        session.value = data;
      }
      ready.value = true;
    });
  }

  /** 是否已登录 */
  function isSignedIn(): boolean {
    return session.value !== null;
  }

  /**
   * 发起微信扫码登录：SDK 返回 Relay 授权地址，同一标签页跳转。
   * 回调在 main.ts 启动阶段由 handleWechatWebCallback 处理。
   */
  async function signInWithWechat(): Promise<void> {
    busy.value = true;
    error.value = null;
    try {
      const { data, error: e } = await cloud.auth.signInWithOAuth({
        provider: 'wechat',
        redirectTo: window.location.origin,
      });
      if (e) {
        error.value = e.message;
        return;
      }
      window.location.assign(data.url);
    } catch (err) {
      error.value = err instanceof Error ? err.message : '微信登录失败，请重试';
    } finally {
      busy.value = false;
    }
  }

  /** 登出（无论服务端结果如何都清本地） */
  async function signOut(): Promise<void> {
    await cloud.auth.signOut();
    session.value = null;
  }

  /**
   * 登录成功后触发云端同步（拉取合并 + 上传）。返回是否成功。
   * 由调用方（登录回调或显式同步按钮）调用，避免在 store 初始化时自动触发。
   */
  async function syncAfterLogin(): Promise<boolean> {
    if (!session.value) {
      return false;
    }
    try {
      await syncOnLogin();
      return true;
    } catch (err) {
      error.value = err instanceof Error ? err.message : '云端同步失败';
      return false;
    }
  }

  function dispose(): void {
    unsubscribe?.();
    unsubscribe = null;
  }

  return {
    session,
    ready,
    busy,
    error,
    init,
    isSignedIn,
    signInWithWechat,
    signOut,
    syncAfterLogin,
    dispose,
  };
});
