import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useSettingsStore } from '../settings';
import { storage } from '@/services/storageService';

const STORAGE_KEY = 'raa:settings';

describe('settings store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    storage.remove(STORAGE_KEY);
  });

  it('默认值 dark / 3 / false', () => {
    const store = useSettingsStore();
    expect(store.theme).toBe('dark');
    expect(store.dailyCount).toBe(3);
    expect(store.autoPronounce).toBe(false);
  });

  it('setTheme 切换并持久化', () => {
    const store = useSettingsStore();
    store.setTheme('light');
    expect(store.theme).toBe('light');

    setActivePinia(createPinia());
    const restored = useSettingsStore();
    expect(restored.theme).toBe('light');
  });

  it('setDailyCount 更新，非法值忽略', () => {
    const store = useSettingsStore();
    store.setDailyCount(5);
    expect(store.dailyCount).toBe(5);
    store.setDailyCount(0);
    expect(store.dailyCount).toBe(5);
    store.setDailyCount(Number.NaN);
    expect(store.dailyCount).toBe(5);
  });

  it('setAutoPronounce 切换', () => {
    const store = useSettingsStore();
    store.setAutoPronounce(true);
    expect(store.autoPronounce).toBe(true);
  });

  it('reset 恢复默认', () => {
    const store = useSettingsStore();
    store.setTheme('light');
    store.setDailyCount(7);
    store.setAutoPronounce(true);
    store.reset();
    expect(store.theme).toBe('dark');
    expect(store.dailyCount).toBe(3);
    expect(store.autoPronounce).toBe(false);
  });
});
