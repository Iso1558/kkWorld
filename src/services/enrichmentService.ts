/**
 * 有道增强数据服务（二期-05d）。
 *
 * 加载离线预拉取的有道增强数据（public/data/youdao-enrich.json），
 * 为闪卡背面提供词源、搭配、双语例句等补充字段。
 * 属于 services 层：不依赖 Vue/reactivity/组件/store。
 */
import type { WordEnrichment, YoudaoEnrichmentMap } from '@/types/dictionary';
import { dataUrl } from '@/utils/baseUrl';

/** fetch 响应最小接口，便于测试注入 mock */
export interface EnrichFetchResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

/** 可注入的 fetcher 签名 */
export type EnrichFetcher = (url: string) => Promise<EnrichFetchResponseLike>;

/** 默认 fetcher */
const defaultFetcher: EnrichFetcher = (url: string) => fetch(url);

export class EnrichmentService {
  private map: YoudaoEnrichmentMap = {};
  private loaded = false;
  private readonly fetchFn: EnrichFetcher;

  constructor(fetchFn: EnrichFetcher = defaultFetcher) {
    this.fetchFn = fetchFn;
  }

  isReady(): boolean {
    return this.loaded;
  }

  async load(url = dataUrl('youdao-enrich.json')): Promise<void> {
    const res = await this.fetchFn(url);
    if (!res.ok) {
      throw new Error(`增强数据加载失败: ${res.status}`);
    }
    this.map = (await res.json()) as YoudaoEnrichmentMap;
    this.loaded = true;
  }

  /** 按单词文本查增强数据（大小写敏感，与词典一致） */
  getEnrichment(word: string): WordEnrichment | undefined {
    return this.map[word];
  }
}

/** 单例 */
export const enrichmentService = new EnrichmentService();
