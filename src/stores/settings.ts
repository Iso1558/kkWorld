/**
 * 设置 store（架构 §5 / §7.2）。
 *
 * 持有 Settings（theme: 'dark' / dailyCount: 3 / autoPronounce: false 默认），
 * 持久化 `raa:settings`。
 */
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { storage } from '@/services/storageService';
import { schedulePush } from '@/services/syncTrigger';
import type { Settings, Theme } from '@/types/dictionary';

const STORAGE_KEY = 'raa:settings';

/** 读取本地设置并校验字段，非法值回退默认 */
function loadSettings(): Settings {
  const stored = storage.get<Partial<Settings> | null>(STORAGE_KEY, null);
  return {
    theme: stored?.theme === 'light' ? 'light' : 'dark',
    dailyCount:
      typeof stored?.dailyCount === 'number' && Number.isFinite(stored.dailyCount) && stored.dailyCount > 0
        ? stored.dailyCount
        : 3,
    autoPronounce: stored?.autoPronounce === true,
  };
}

export const useSettingsStore = defineStore('settings', () => {
  const state = ref<Settings>(loadSettings());

  const theme = computed(() => state.value.theme);
  const dailyCount = computed(() => state.value.dailyCount);
  const autoPronounce = computed(() => state.value.autoPronounce);

  function persist(): void {
    storage.set(STORAGE_KEY, state.value);
    schedulePush();
  }

  function setTheme(value: Theme): void {
    state.value = { ...state.value, theme: value };
    persist();
  }

  function setDailyCount(count: number): void {
    if (!Number.isFinite(count) || count < 1) {
      return;
    }
    state.value = { ...state.value, dailyCount: count };
    persist();
  }

  function setAutoPronounce(value: boolean): void {
    state.value = { ...state.value, autoPronounce: value };
    persist();
  }

  function reset(): void {
    state.value = { theme: 'dark', dailyCount: 3, autoPronounce: false };
    storage.remove(STORAGE_KEY);
  }

  return { theme, dailyCount, autoPronounce, setTheme, setDailyCount, setAutoPronounce, reset };
});
