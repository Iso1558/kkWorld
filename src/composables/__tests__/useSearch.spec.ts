import { afterEach, describe, expect, it, vi } from 'vitest';
import { dispatchSearch, useSearch } from '../useSearch';
import type { Root, Word, WordHit } from '@/types/dictionary';

function makeWord(id: string, word: string): Word {
  return {
    id,
    word,
    phonetic: '',
    pos: '',
    meaning: '释义',
    breakdown: '',
    mnemonic: '',
    collocations: [],
    exampleSentence: '',
    exampleSource: '',
    notes: '',
  };
}

const spectRoot: Root = {
  id: 'root_spect',
  root: 'spect',
  meaning: '看',
  etymology: '',
  variants: ['spec', 'spect'],
  words: [makeWord('word_spectator', 'spectator')],
};

const actRoot: Root = {
  id: 'root_act_ag',
  root: 'act/ag',
  meaning: '做',
  etymology: '',
  variants: [],
  words: [makeWord('word_agent', 'agent')],
};

const spectatorHit: WordHit = { word: spectRoot.words[0], root: spectRoot };

function makeDict() {
  const getRootByText = vi.fn<(text: string) => Root | undefined>();
  const reverseLookup = vi.fn<(word: string) => WordHit | undefined>();
  const searchRoots = vi.fn<(query: string) => Root[]>();
  const searchWords = vi.fn<(query: string) => WordHit[]>();
  return { getRootByText, reverseLookup, searchRoots, searchWords };
}

describe('dispatchSearch 分派逻辑', () => {
  it('空输入/纯空白返回 empty，且不查询', () => {
    const dict = makeDict();
    expect(dispatchSearch('', dict)).toEqual({ type: 'empty' });
    expect(dispatchSearch('   ', dict)).toEqual({ type: 'empty' });
    expect(dict.getRootByText).not.toHaveBeenCalled();
  });

  it('精确词根命中优先', () => {
    const dict = makeDict();
    dict.getRootByText.mockReturnValue(spectRoot);
    expect(dispatchSearch('spect', dict)).toEqual({ type: 'root', root: spectRoot });
    expect(dict.reverseLookup).not.toHaveBeenCalled();
  });

  it('精确单词命中次之', () => {
    const dict = makeDict();
    dict.getRootByText.mockReturnValue(undefined);
    dict.reverseLookup.mockReturnValue(spectatorHit);
    expect(dispatchSearch('spectator', dict)).toEqual({ type: 'word', hit: spectatorHit });
    expect(dict.searchWords).not.toHaveBeenCalled();
  });

  it('子串兜底：roots + words 列表', () => {
    const dict = makeDict();
    dict.getRootByText.mockReturnValue(undefined);
    dict.reverseLookup.mockReturnValue(undefined);
    dict.searchRoots.mockReturnValue([actRoot]);
    dict.searchWords.mockReturnValue([spectatorHit]);
    expect(dispatchSearch('spec', dict)).toEqual({
      type: 'list',
      roots: [actRoot],
      words: [spectatorHit],
    });
  });

  it('子串兜底：words 截断到 20 条', () => {
    const dict = makeDict();
    dict.getRootByText.mockReturnValue(undefined);
    dict.reverseLookup.mockReturnValue(undefined);
    dict.searchRoots.mockReturnValue([]);
    const many: WordHit[] = Array.from({ length: 25 }, (_, i) => ({
      word: makeWord(`word_${i}`, `w${i}`),
      root: actRoot,
    }));
    dict.searchWords.mockReturnValue(many);

    const result = dispatchSearch('w', dict);
    expect(result.type).toBe('list');
    if (result.type === 'list') {
      expect(result.words).toHaveLength(20);
    }
  });

  it('子串兜底：roots 截断到 20 条', () => {
    const dict = makeDict();
    dict.getRootByText.mockReturnValue(undefined);
    dict.reverseLookup.mockReturnValue(undefined);
    const manyRoots: Root[] = Array.from({ length: 25 }, (_, i) => ({
      ...actRoot,
      id: `root_${i}`,
      root: `r${i}`,
    }));
    dict.searchRoots.mockReturnValue(manyRoots);
    dict.searchWords.mockReturnValue([]);

    const result = dispatchSearch('r', dict);
    expect(result.type).toBe('list');
    if (result.type === 'list') {
      expect(result.roots).toHaveLength(20);
    }
  });
});

describe('useSearch 300ms 防抖', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('输入后 300ms 才更新结果', () => {
    vi.useFakeTimers();
    const dict = makeDict();
    dict.getRootByText.mockReturnValue(undefined);
    dict.reverseLookup.mockReturnValue(undefined);
    dict.searchRoots.mockReturnValue([]);
    dict.searchWords.mockReturnValue([]);

    const { query, result } = useSearch(dict);
    expect(result.value).toEqual({ type: 'empty' });

    query.value = 'sp';
    expect(result.value).toEqual({ type: 'empty' });
    vi.advanceTimersByTime(299);
    expect(result.value).toEqual({ type: 'empty' });
    vi.advanceTimersByTime(1);
    expect(result.value).toEqual({ type: 'list', roots: [], words: [] });
  });

  it('连续输入只触发最后一次查询', () => {
    vi.useFakeTimers();
    const dict = makeDict();
    dict.getRootByText.mockReturnValue(undefined);
    dict.reverseLookup.mockReturnValue(undefined);
    dict.searchRoots.mockReturnValue([]);
    dict.searchWords.mockReturnValue([]);

    const { query, result } = useSearch(dict);
    query.value = 's';
    vi.advanceTimersByTime(100);
    query.value = 'sp';
    vi.advanceTimersByTime(100);
    query.value = 'spe';
    vi.advanceTimersByTime(300);

    expect(dict.searchWords).toHaveBeenCalledTimes(1);
    expect(dict.searchWords).toHaveBeenCalledWith('spe');
    expect(result.value).toEqual({ type: 'list', roots: [], words: [] });
  });
});
