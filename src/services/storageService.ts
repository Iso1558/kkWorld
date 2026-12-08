/**
 * 本地存储封装（架构 §3.3）。
 *
 * 通过 `StorageBackend` 接口抽象底层存储，一期使用 localStorage，
 * 二期 IndexedDB 后端实现相同签名即可透明切换。业务层无感知。
 *
 * 本文件属于 services 层：只做 IO 封装，不依赖 Vue/reactivity/组件/store。
 */

/** 浏览器 Storage 的最小接口，便于测试注入内存 mock */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 存储后端抽象接口（架构 §3.3） */
export interface StorageBackend {
  get<T>(key: string, fallback: T): T;
  set<T>(key: string, value: T): void;
  remove(key: string): void;
}

/** 内存存储实现，用于测试环境 / 浏览器禁用 localStorage 时的降级 */
function createMemoryStorage(): StorageLike {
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

/** 解析默认底层存储：优先 window.localStorage，不可用时降级为内存存储 */
function resolveStorage(): StorageLike {
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage) {
        return window.localStorage;
      }
    } catch {
      // 隐私模式 / 禁用 localStorage 时降级为内存存储，避免启动崩溃
    }
  }
  return createMemoryStorage();
}

/** localStorage 后端：JSON 序列化 + try/catch 容错 */
export class LocalStorageBackend implements StorageBackend {
  private readonly store: StorageLike;

  constructor(store?: StorageLike) {
    this.store = store ?? resolveStorage();
  }

  get<T>(key: string, fallback: T): T {
    try {
      const raw = this.store.getItem(key);
      if (raw === null) {
        return fallback;
      }
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  set<T>(key: string, value: T): void {
    try {
      this.store.setItem(key, JSON.stringify(value));
    } catch {
      // 写入失败（如配额满）静默降级，不打断业务主流程
    }
  }

  remove(key: string): void {
    try {
      this.store.removeItem(key);
    } catch {
      // 删除失败忽略
    }
  }
}

/** 单例，二期可替换为 IndexedDBBackend（同签名） */
export const storage: StorageBackend = new LocalStorageBackend();
