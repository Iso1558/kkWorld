import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useDictionaryStore } from '../dictionary';
import { dictionaryService } from '@/services/dictionaryService';

describe('dictionary store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('初始 idle 且查询为空', () => {
    const store = useDictionaryStore();
    expect(store.status).toBe('idle');
    expect(store.error).toBeNull();
    expect(store.isReady()).toBe(false);
    expect(store.getRootById('x')).toBeUndefined();
    expect(store.getLetters()).toEqual([]);
  });

  it('load 失败设置 error', async () => {
    vi.spyOn(dictionaryService, 'load').mockRejectedValue(new Error('词典加载失败: 500'));
    const store = useDictionaryStore();
    await store.load('/bad');
    expect(store.status).toBe('error');
    expect(store.error).toBe('词典加载失败: 500');
  });

  it('load 成功设置 ready', async () => {
    vi.spyOn(dictionaryService, 'load').mockResolvedValue(undefined);
    const store = useDictionaryStore();
    await store.load('/ok');
    expect(store.status).toBe('ready');
    expect(store.error).toBeNull();
  });

  it('ready 后重复 load 直接返回，不重复请求', async () => {
    const spy = vi.spyOn(dictionaryService, 'load').mockResolvedValue(undefined);
    const store = useDictionaryStore();
    await store.load('/ok');
    await store.load('/again');
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
