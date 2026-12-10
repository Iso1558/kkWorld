/**
 * 音节切分数据服务（二期-音节切词）。
 *
 * 加载离线预生成的音节切分数据（public/data/syllables.json），
 * 为闪卡正面提供单词音节展示（如 utensil -> u·ten·sil）。
 * 属于 services 层：不依赖 Vue/reactivity/组件/store。
 */
import type { SyllableMap, SyllableEntry } from '@/types/dictionary';

/** fetch 响应最小接口，便于测试注入 mock */
export interface SyllableFetchResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

/** 可注入的 fetcher 签名 */
export type SyllableFetcher = (url: string) => Promise<SyllableFetchResponseLike>;

/** 默认 fetcher */
const defaultFetcher: SyllableFetcher = (url: string) => fetch(url);

export class SyllableService {
  private map: SyllableMap = {};
  private loaded = false;
  private readonly fetchFn: SyllableFetcher;

  constructor(fetchFn: SyllableFetcher = defaultFetcher) {
    this.fetchFn = fetchFn;
  }

  isReady(): boolean {
    return this.loaded;
  }

  async load(url = '/data/syllables.json'): Promise<void> {
    const res = await this.fetchFn(url);
    if (!res.ok) {
      throw new Error(`音节数据加载失败: ${res.status}`);
    }
    this.map = (await res.json()) as SyllableMap;
    this.loaded = true;
  }

  /** 按单词文本查音节条目（大小写敏感，与词典一致）。未命中返回 undefined */
  getEntry(word: string): SyllableEntry | undefined {
    return this.map[word];
  }

  /** 按单词文本查音节列表（仅字母音节）。未命中返回 undefined */
  getSyllables(word: string): string[] | undefined {
    return this.map[word]?.syllables;
  }
}

/** 单例 */
export const syllableService = new SyllableService();
