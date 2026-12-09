/**
 * 词典数据 store（架构 §5）。
 *
 * 只做「状态 + 加载编排 + 暴露 service 查询方法」，复杂索引与查询逻辑下沉
 * dictionaryService。依赖方向：store → service（允许）。
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { dictionaryService } from '@/services/dictionaryService';

export type DictionaryStatus = 'idle' | 'loading' | 'ready' | 'error';

export const useDictionaryStore = defineStore('dictionary', () => {
  const status = ref<DictionaryStatus>('idle');
  const error = ref<string | null>(null);

  async function load(url?: string): Promise<void> {
    if (status.value === 'loading' || status.value === 'ready') {
      return;
    }
    status.value = 'loading';
    error.value = null;
    try {
      await dictionaryService.load(url);
      status.value = 'ready';
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err);
      status.value = 'error';
    }
  }

  return {
    status,
    error,
    load,
    // 暴露 service 查询方法，保持薄 store
    isReady: () => dictionaryService.isReady(),
    getRootById: (id: string) => dictionaryService.getRootById(id),
    getRootByText: (text: string) => dictionaryService.getRootByText(text),
    reverseLookup: (word: string) => dictionaryService.reverseLookup(word),
    searchWords: (query: string) => dictionaryService.searchWords(query),
    searchRoots: (query: string) => dictionaryService.searchRoots(query),
    getRootsByLetter: (letter: string) => dictionaryService.getRootsByLetter(letter),
    getRootsByKind: (kind: 'root' | 'prefix' | 'suffix') => dictionaryService.getRootsByKind(kind),
    getLetters: () => dictionaryService.getLetters(),
    getAllRootsInOrder: () => dictionaryService.getAllRootsInOrder(),
    getWordsByIds: (ids: string[]) => dictionaryService.getWordsByIds(ids),
    getAllWords: () => dictionaryService.getAllWords(),
  };
});
