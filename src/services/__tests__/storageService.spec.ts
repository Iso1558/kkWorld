import { describe, expect, it } from 'vitest';
import { LocalStorageBackend } from '../storageService';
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
