/**
 * 清空本地数据（架构 §3.3，设置页）。
 *
 * 集中维护所有本地数据键，供 SettingsView 调用；把「清空」动作收敛到
 * composables 层，保持 views → composables → services 的依赖方向。
 */
import { storage } from '@/services/storageService';

/** 全部本地数据键（raa: 命名空间） */
export const LOCAL_DATA_KEYS: readonly string[] = [
  'raa:settings',
  'raa:favorites',
  'raa:dailyPlan',
  'raa:review',
  'raa:quiz',
];

export function useDataReset() {
  /** 删除全部本地数据键（是否刷新页面由调用方决定） */
  async function clearAll(): Promise<void> {
    if (storage.clear) {
      await storage.clear();
      return;
    }
    for (const key of LOCAL_DATA_KEYS) {
      storage.remove(key);
    }
  }

  return { clearAll };
}
