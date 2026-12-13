/**
 * 本地存储封装（架构 §3.3）。
 *
 * 通过 `StorageBackend` 接口抽象底层存储。三期起改用 IndexedDB（容量大、
 * 异步、无配额焦虑），IndexedDB 不可用时降级 localStorage，再降级内存。
 * 业务层（store）无感知：接口保持同步签名，底层在应用启动时 `await init()`
 * 一次性把 IndexedDB 全量数据载入内存缓存，之后读写走内存（快），异步落盘。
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
  /** 异步初始化（IndexedDB 后端用于载入数据；内存/localStorage 后端为 no-op） */
  init?(): Promise<void>;
  get<T>(key: string, fallback: T): T;
  set<T>(key: string, value: T): void;
  remove(key: string): void;
  /** 清空全部数据（用于「清空本地数据」入口） */
  clear?(): Promise<void> | void;
}

/** 内存存储实现，用于测试环境 / 浏览器禁用存储时的降级 */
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

  async init(): Promise<void> {
    // localStorage 无需异步初始化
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

  async clear(): Promise<void> {
    // localStorage 无批量清空接口，由调用方逐个 remove
  }
}

// —— IndexedDB 后端 ——

const DB_NAME = 'raa-storage';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

/** 是否支持 IndexedDB（浏览器环境 + window.indexedDB 存在） */
function isIndexedDBAvailable(): boolean {
  return typeof window !== 'undefined' && 'indexedDB' in window;
}

/** 解析 IndexedDB 工厂：浏览器环境返回 window.indexedDB，否则 null */
function resolveIDBFactory(): IDBFactory | null {
  return isIndexedDBAvailable() ? window.indexedDB : null;
}

/**
 * IndexedDB 后端：启动时异步载入全量 KV 到内存，之后同步读写内存 + 异步落盘。
 *
 * 核心原则：**内存 cache 是唯一事实来源**。无论底层是 IndexedDB 还是降级
 * localStorage，都只是 cache 的持久化层。init() 把持久化层数据载入 cache；
 * get 永远读 cache；set 更新 cache 后异步写持久化层。
 *
 * 设计取舍：IndexedDB 原生 API 全是异步的，若让 store 直接 await 会传染到
 * 所有初始化逻辑。故用「内存镜像 + 异步落盘」，store 保持同步签名。
 */
export class IndexedDBBackend implements StorageBackend {
  private readonly cache = new Map<string, string>();
  private db: IDBDatabase | null = null;
  private useIDB = false;
  private initPromise: Promise<void> | null = null;
  private readonly idbFactory: IDBFactory | null;
  private readonly fallback: LocalStorageBackend;

  constructor(factory?: IDBFactory | null, fallback?: LocalStorageBackend) {
    this.idbFactory = factory !== undefined ? factory : resolveIDBFactory();
    this.fallback = fallback ?? new LocalStorageBackend();
  }

  /** 初始化：优先 IndexedDB，失败降级 localStorage；把持久化数据载入内存 cache */
  async init(): Promise<void> {
    if (this.initPromise) {
      return this.initPromise;
    }
    this.initPromise = this.doInit();
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    if (!this.idbFactory) {
      // 无 IndexedDB 环境：从 localStorage 载入数据到 cache
      this.useIDB = false;
      this.loadFromFallback();
      return;
    }

    try {
      const db = await this.openDB();
      this.db = db;
      this.useIDB = true;
      await this.loadAll();
      await this.migrateFromLocalStorage();
    } catch {
      // IndexedDB 打开失败（隐私模式等）：降级 localStorage
      this.db = null;
      this.useIDB = false;
      this.loadFromFallback();
    }
  }

  /** 降级：把 localStorage 里的数据载入内存 cache */
  private loadFromFallback(): void {
    const keys = ['raa:settings', 'raa:favorites', 'raa:dailyPlan', 'raa:review', 'raa:quiz'];
    for (const key of keys) {
      const raw = this.fallback.get<string | null>(key, null);
      if (raw !== null) {
        this.cache.set(key, JSON.stringify(raw));
      }
    }
  }

  /**
   * 数据迁移：老版本用 localStorage 存 `raa:*`，切 IndexedDB 后需把旧数据搬过来，
   * 否则老用户收藏/进度会「消失」。仅当 IndexedDB 为空且 localStorage 有 raa:* 时迁移，
   * 迁移完成后清掉 localStorage 里的 raa:* 键（避免双份）。
   */
  private async migrateFromLocalStorage(): Promise<void> {
    if (this.cache.size > 0) {
      return; // IndexedDB 已有数据，不覆盖
    }
    const keys = ['raa:settings', 'raa:favorites', 'raa:dailyPlan', 'raa:review', 'raa:quiz'];
    for (const key of keys) {
      const raw = this.fallback.get<string | null>(key, null);
      if (raw !== null) {
        this.cache.set(key, JSON.stringify(raw));
        this.persist(key, JSON.stringify(raw));
        this.fallback.remove(key);
      }
    }
  }

  private openDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const factory = this.idbFactory as IDBFactory;
      const req = factory.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  /** 把 IndexedDB 全量 KV 载入内存缓存 */
  private loadAll(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        resolve();
        return;
      }
      const tx = this.db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = req.result as IDBValidKey[];
        if (keys.length === 0) {
          resolve();
          return;
        }
        const allReq = store.getAll();
        allReq.onsuccess = () => {
          const values = allReq.result as string[];
          keys.forEach((key, i) => {
            this.cache.set(String(key), values[i]);
          });
          resolve();
        };
        allReq.onerror = () => reject(allReq.error);
      };
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error);
    });
  }

  /** 异步写持久化层（内存已更新，此处仅落盘；失败静默） */
  private persist(key: string, value: string | null): void {
    if (!this.useIDB || !this.db) {
      // 降级 localStorage：直接操作底层 StorageLike（存原始字符串，不再 JSON 封装）
      if (value === null) {
        this.fallback.remove(key);
      } else {
        this.fallback.set(key, value as unknown as string);
      }
      return;
    }
    try {
      const tx = this.db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (value === null) {
        store.delete(key);
      } else {
        store.put(value, key);
      }
    } catch {
      // 落盘失败静默（内存已有最新值）
    }
  }

  get<T>(key: string, fallback: T): T {
    const raw = this.cache.get(key);
    if (raw === undefined) {
      return fallback;
    }
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  set<T>(key: string, value: T): void {
    const raw = JSON.stringify(value);
    this.cache.set(key, raw);
    this.persist(key, raw);
  }

  remove(key: string): void {
    this.cache.delete(key);
    this.persist(key, null);
  }

  async clear(): Promise<void> {
    this.cache.clear();
    if (this.useIDB && this.db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = this.db!.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    } else {
      // 降级：清 localStorage 的 raa:* 键
      const keys = ['raa:settings', 'raa:favorites', 'raa:dailyPlan', 'raa:review', 'raa:quiz'];
      for (const key of keys) {
        this.fallback.remove(key);
      }
    }
  }
}

/** 单例：优先 IndexedDB，降级 localStorage（再降级内存） */
export const storage: StorageBackend = new IndexedDBBackend();
