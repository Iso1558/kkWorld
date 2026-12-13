/**
 * 词典加载 + 索引构建 + 查询接口（架构 §3.1 / §3.2）。
 *
 * 一次构建、多次查询：内存 Map 支撑 O(1) 精确查询，扁平数组支撑子串扫描。
 * 本文件属于 services 层：不依赖 Vue/reactivity/组件/store。
 */
import { normalize } from '@/utils/normalize';
import { dataUrl } from '@/utils/baseUrl';
import type { DictionaryData, Root, RootKind, Word, WordHit } from '@/types/dictionary';

/** fetch 响应最小接口，便于测试注入 mock（避免依赖真实 Response 对象） */
export interface FetchResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

/** 可注入的 fetcher 签名 */
export type DictionaryFetcher = (url: string) => Promise<FetchResponseLike>;

/** 默认 fetcher：使用全局 fetch 拉取静态 JSON */
const defaultFetcher: DictionaryFetcher = (url: string) => fetch(url);

/**
 * 把讲义数据里用于换行的 `<br>`/`<br/>` 标签统一转成换行符 `\n`，
 * 供前端用 `white-space: pre-line` 渲染。数据源自本地讲义（可信），
 * 但仍避免 v-html，保留纯文本渲染以杜绝注入风险。
 */
function normalizeLineBreaks(text: string): string {
  return text.replace(/<br\s*\/?>/gi, '\n');
}

export class DictionaryService {
  private data: DictionaryData | null = null;
  private readonly rootById = new Map<string, Root>();
  private readonly rootByText = new Map<string, Root>();
  private readonly wordById = new Map<string, WordHit>();
  private readonly wordByText = new Map<string, WordHit>();
  private readonly rootByLetter = new Map<string, Root[]>();
  private flatWords: WordHit[] = [];
  private orderedRoots: Root[] = [];
  private readonly fetchFn: DictionaryFetcher;

  constructor(fetchFn: DictionaryFetcher = defaultFetcher) {
    this.fetchFn = fetchFn;
  }

  isReady(): boolean {
    return this.data !== null;
  }

  async load(url = dataUrl('dictionary.json')): Promise<void> {
    const res = await this.fetchFn(url);
    if (!res.ok) {
      throw new Error(`词典加载失败: ${res.status}`);
    }
    const data = (await res.json()) as DictionaryData;
    this.buildIndexes(data);
  }

  /** 构建 5 个索引（rootById/rootByText/wordById/wordByText/rootByLetter）+ flatWords */
  buildIndexes(data: DictionaryData): void {
    this.data = data;
    this.rootById.clear();
    this.rootByText.clear();
    this.wordById.clear();
    this.wordByText.clear();
    this.rootByLetter.clear();
    this.flatWords = [];
    this.orderedRoots = [];

    for (const root of data.roots) {
      // 数据规范化：溯源/例句中的 <br> 转成换行符（详见 normalizeLineBreaks）
      if (root.etymology) {
        root.etymology = normalizeLineBreaks(root.etymology);
      }
      this.rootById.set(root.id, root);
      this.rootByText.set(normalize(root.root), root);

      for (const word of root.words) {
        if (word.exampleSentence) {
          word.exampleSentence = normalizeLineBreaks(word.exampleSentence);
        }
        const hit: WordHit = { word, root };
        this.wordById.set(word.id, hit);
        this.wordByText.set(normalize(word.word), hit);
        this.flatWords.push(hit);
      }

      const letter = normalize(root.root).charAt(0);
      if (letter) {
        const bucket = this.rootByLetter.get(letter) ?? [];
        bucket.push(root);
        this.rootByLetter.set(letter, bucket);
      }
    }

    // 稳定有序：按归一化词根文本排序，供带背切分（架构 §4.1）
    this.orderedRoots = [...data.roots].sort((a, b) => {
      const na = normalize(a.root);
      const nb = normalize(b.root);
      if (na !== nb) {
        return na.localeCompare(nb);
      }
      return a.root.localeCompare(b.root);
    });
  }

  // —— 词根查询 ——

  getRootById(id: string): Root | undefined {
    return this.rootById.get(id);
  }

  getRootByText(text: string): Root | undefined {
    return this.rootByText.get(normalize(text));
  }

  searchRoots(query: string): Root[] {
    const q = query.trim();
    if (!q) {
      return [];
    }
    const norm = normalize(q);
    const matchByNorm = norm.length > 0;
    const roots = this.data?.roots ?? [];
    return roots.filter(
      (root) => (matchByNorm && normalize(root.root).includes(norm)) || root.meaning.includes(q),
    );
  }

  // —— 单词反查 / 搜索 ——

  reverseLookup(word: string): WordHit | undefined {
    return this.wordByText.get(normalize(word));
  }

  searchWords(query: string): WordHit[] {
    const q = query.trim();
    if (!q) {
      return [];
    }
    const norm = normalize(q);
    const matchByNorm = norm.length > 0;
    return this.flatWords.filter(
      (hit) => (matchByNorm && normalize(hit.word.word).includes(norm)) || hit.word.meaning.includes(q),
    );
  }

  getWordById(id: string): WordHit | undefined {
    return this.wordById.get(id);
  }

  // —— 字母索引 ——

  getLetters(): string[] {
    return [...this.rootByLetter.keys()].sort();
  }

  getRootsByLetter(letter: string): Root[] {
    const key = letter.trim().toLowerCase();
    if (!key) {
      return [];
    }
    return [...(this.rootByLetter.get(key.charAt(0)) ?? [])];
  }

  // —— 前后缀查询（二期） ——

  /**
   * 按词根种类筛选（prefix / suffix）。
   * 缺省 kind 的词根视为 root，不纳入 prefix/suffix 结果。
   * 返回顺序与 getAllRootsInOrder 一致（稳定有序）。
   */
  getRootsByKind(kind: RootKind): Root[] {
    return this.orderedRoots.filter((root) => (root.kind ?? 'root') === kind);
  }

  // —— 带背 / 生词本支撑 ——

  getAllRootsInOrder(): Root[] {
    return [...this.orderedRoots];
  }

  getWordsByIds(ids: string[]): WordHit[] {
    const hits: WordHit[] = [];
    for (const id of ids) {
      const hit = this.wordById.get(id);
      if (hit) {
        hits.push(hit);
      }
    }
    return hits;
  }

  /** 全库单词（按词根顺序展开），供自测/闪卡等二期功能作候选池 */
  getAllWords(): Word[] {
    return this.flatWords.map((hit) => hit.word);
  }
}

/** 单例，供 store 层引用 */
export const dictionaryService = new DictionaryService();
