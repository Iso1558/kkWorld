/**
 * 搜索防抖 + 结果类型分派（架构 §4.2）。
 *
 * 分派逻辑抽成纯函数 dispatchSearch（精确词根优先 → 精确单词次之 → 子串兜底），
 * composable 仅负责 300ms 防抖与响应式状态，便于单测。
 */
import { ref, watch } from 'vue';
import type { Root, WordHit } from '@/types/dictionary';

export type SearchResult =
  | { type: 'empty' }
  | { type: 'root'; root: Root }
  | { type: 'word'; hit: WordHit }
  | { type: 'list'; roots: Root[]; words: WordHit[] };

/** useSearch 依赖的最小查询接口（dictionaryService / dictionary store 均满足） */
export interface SearchQuery {
  getRootByText(text: string): Root | undefined;
  reverseLookup(word: string): WordHit | undefined;
  searchRoots(query: string): Root[];
  searchWords(query: string): WordHit[];
}

/** 子串兜底时列表截断上限，防止长列表（中文单字反查可能命中极多） */
const MAX_ROOT_RESULTS = 20;
const MAX_WORD_RESULTS = 20;

/**
 * 搜索分派（纯函数）：精确词根优先 → 精确单词次之 → 子串兜底（roots + words）。
 *
 * @param query 用户输入的原始查询
 * @param dict 查询接口
 */
export function dispatchSearch(query: string, dict: SearchQuery): SearchResult {
  const q = query.trim();
  if (!q) {
    return { type: 'empty' };
  }

  const root = dict.getRootByText(q);
  if (root) {
    return { type: 'root', root };
  }

  const word = dict.reverseLookup(q);
  if (word) {
    return { type: 'word', hit: word };
  }

  const roots = dict.searchRoots(q).slice(0, MAX_ROOT_RESULTS);
  const words = dict.searchWords(q).slice(0, MAX_WORD_RESULTS);
  return { type: 'list', roots, words };
}

export function useSearch(dict: SearchQuery, debounceMs = 300) {
  const query = ref('');
  const result = ref<SearchResult>({ type: 'empty' });
  let timer: ReturnType<typeof setTimeout> | null = null;

  watch(
    query,
    () => {
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        result.value = dispatchSearch(query.value, dict);
        timer = null;
      }, debounceMs);
    },
    { flush: 'sync' },
  );

  return { query, result };
}
