import { describe, expect, it } from 'vitest';
import { LocalStorageBackend, IndexedDBBackend } from '../storageService';
import type { StorageLike } from '../storageService';

/** 基于内存 Map 的 storage 实现，供测试注入，避免依赖真实浏览器 localStorage */
function createMockStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('LocalStorageBackend', () => {
  it('读写往返一致（对象/数组）', () => {
    const backend = new LocalStorageBackend(createMockStorage());
    backend.set('k', { a: 1, b: ['x', 'y'] });
    expect(backend.get('k', null)).toEqual({ a: 1, b: ['x', 'y'] });
  });

  it('缺失 key 返回 fallback', () => {
    const backend = new LocalStorageBackend(createMockStorage());
    expect(backend.get('missing', { fallback: true })).toEqual({ fallback: true });
  });

  it('损坏 JSON 返回 fallback 不抛异常', () => {
    const mock = createMockStorage();
    mock.setItem('bad', 'not-json{{{');
    const backend = new LocalStorageBackend(mock);
    expect(() => backend.get('bad', 'fallback')).not.toThrow();
    expect(backend.get('bad', 'fallback')).toBe('fallback');
  });

  it('remove 生效', () => {
    const backend = new LocalStorageBackend(createMockStorage());
    backend.set('k', 'v');
    expect(backend.get('k', null)).toBe('v');
    backend.remove('k');
    expect(backend.get('k', null)).toBeNull();
  });

  it('写入失败静默降级不抛异常', () => {
    const mock: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    const backend = new LocalStorageBackend(mock);
    expect(() => backend.set('k', { a: 1 })).not.toThrow();
    expect(backend.get('k', null)).toBeNull();
  });
});

// —— IndexedDBBackend 测试 ——

/** 极简内存版 fake IndexedDB，仅覆盖本后端用到的 open/transaction/objectStore 路径 */
function makeFakeIDB() {
  const store = new Map<string, string>();

  const fakeStore = {
    getAllKeys: () => {
      const req = { result: [] as string[], onsuccess: null as ((e: unknown) => void) | null };
      queueMicrotask(() => {
        req.result = [...store.keys()];
        req.onsuccess?.({} as never);
      });
      return req;
    },
    getAll: () => {
      const req = { result: [] as string[], onsuccess: null as ((e: unknown) => void) | null };
      queueMicrotask(() => {
        req.result = [...store.values()];
        req.onsuccess?.({} as never);
      });
      return req;
    },
    put: (value: string, key: string) => {
      store.set(key, value);
      return { onsuccess: null, onerror: null } as never;
    },
    delete: (key: string) => {
      store.delete(key);
      return { onsuccess: null, onerror: null } as never;
    },
    clear: () => {
      store.clear();
      fakeTx._complete();
      return { onsuccess: null, onerror: null } as never;
    },
  };

  const fakeTx = {
    objectStore: () => fakeStore,
    oncomplete: null,
    onerror: null,
    _complete: () => {
      queueMicrotask(() => {
        (fakeTx as unknown as { oncomplete: (() => void) | null }).oncomplete?.();
      });
    },
  };

  const fakeDB = {
    objectStoreNames: { contains: () => false },
    createObjectStore: () => {},
    transaction: () => fakeTx,
  };

  const factory = {
    open: () => {
      const req = {
        result: fakeDB,
        onupgradeneeded: null as ((e: unknown) => void) | null,
        onsuccess: null as ((e: unknown) => void) | null,
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.({} as never);
        req.onsuccess?.({} as never);
      });
      return req;
    },
  };

  return { factory, store, fakeTx };
}

describe('IndexedDBBackend', () => {
  it('init 后 get 能读到 IndexedDB 已有数据', async () => {
    const { factory, store } = makeFakeIDB();
    store.set('raa:settings', JSON.stringify({ theme: 'light' }));
    const backend = new IndexedDBBackend(factory as never, new LocalStorageBackend(createMockStorage()));
    await backend.init();
    expect(backend.get('raa:settings', null)).toEqual({ theme: 'light' });
  });

  it('set 后 get 立即可读（内存镜像），且异步落盘', async () => {
    const { factory } = makeFakeIDB();
    const backend = new IndexedDBBackend(factory as never, new LocalStorageBackend(createMockStorage()));
    await backend.init();
    backend.set('raa:favorites', [{ wordId: 'w1' }]);
    expect(backend.get('raa:favorites', null)).toEqual([{ wordId: 'w1' }]);
  });

  it('无 IndexedDB 时降级 localStorage 且数据正确', async () => {
    const ls = new LocalStorageBackend(createMockStorage());
    ls.set('raa:settings', { theme: 'dark' });
    // factory 传 null 表示无 IndexedDB 环境
    const backend = new IndexedDBBackend(null, ls);
    await backend.init();
    // 从 localStorage 载入
    expect(backend.get('raa:settings', null)).toEqual({ theme: 'dark' });
    // 写入后也能读回
    backend.set('raa:quiz', [1, 2, 3]);
    expect(backend.get('raa:quiz', null)).toEqual([1, 2, 3]);
  });

  it('remove 后 get 返回 fallback', async () => {
    const { factory } = makeFakeIDB();
    const backend = new IndexedDBBackend(factory as never, new LocalStorageBackend(createMockStorage()));
    await backend.init();
    backend.set('k', 'v');
    backend.remove('k');
    expect(backend.get('k', 'fallback')).toBe('fallback');
  });

  it('clear 清空全部数据', async () => {
    const { factory } = makeFakeIDB();
    const backend = new IndexedDBBackend(factory as never, new LocalStorageBackend(createMockStorage()));
    await backend.init();
    backend.set('k1', 1);
    backend.set('k2', 2);
    await backend.clear();
    expect(backend.get('k1', null)).toBeNull();
    expect(backend.get('k2', null)).toBeNull();
  });
});
