import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DictionaryService } from '../dictionaryService';
import type { DictionaryData, Root, Word } from '@/types/dictionary';

/** 构造最小可用 Word fixture，补齐所有必含字段 */
function makeWord(id: string, word: string, meaning = '释义'): Word {
  return {
    id,
    word,
    phonetic: '',
    pos: '',
    meaning,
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
  variants: [],
  words: [makeWord('word_spectator', 'spectator', '观众')],
};

const actRoot: Root = {
  id: 'root_act_ag',
  root: 'act/ag',
  meaning: '做、行动',
  etymology: '',
  variants: [],
  words: [makeWord('word_agent', 'agent', '代理人'), makeWord('word_act', 'act', '行动')],
};

const bellRoot: Root = {
  id: 'root_bell',
  root: 'bell',
  meaning: '战争',
  etymology: '',
  variants: [],
  words: [makeWord('word_rebel', 'rebel', '反叛')],
};

// 前缀词根 fixture（用于 getRootsByKind 测试）
const unRoot: Root = {
  id: 'root_un',
  root: 'un',
  meaning: '无、不、否定',
  etymology: '',
  variants: [],
  kind: 'prefix',
  words: [makeWord('word_unfair', 'unfair', '不公平的')],
};

// 后缀词根 fixture
const graphRoot: Root = {
  id: 'root_graph',
  root: 'graph',
  meaning: '描画、记录',
  etymology: '',
  variants: [],
  kind: 'suffix',
  words: [makeWord('word_photograph', 'photograph', '照片')],
};

function makeData(): DictionaryData {
  return {
    version: '1.0.0',
    generatedAt: '',
    roots: [spectRoot, actRoot, bellRoot, unRoot, graphRoot],
  };
}

function makeService(data: DictionaryData = makeData()): DictionaryService {
  const service = new DictionaryService(async () => ({
    ok: true,
    status: 200,
    json: async () => data,
  }));
  service.buildIndexes(data);
  return service;
}

describe('DictionaryService', () => {
  it('精确查询词根（O(1)，归一化命中）', () => {
    const service = makeService();
    expect(service.getRootByText('Spect')).toBe(spectRoot);
    expect(service.getRootByText('act/ag')).toBe(actRoot);
    expect(service.getRootByText('ACT/AG')).toBe(actRoot);
    expect(service.getRootByText('nonexistent')).toBeUndefined();
  });

  it('getRootById 命中', () => {
    const service = makeService();
    expect(service.getRootById('root_spect')).toBe(spectRoot);
    expect(service.getRootById('missing')).toBeUndefined();
  });

  it('reverseLookup 命中携带所属词根', () => {
    const service = makeService();
    expect(service.reverseLookup('spectator')).toEqual({ word: spectRoot.words[0], root: spectRoot });
    expect(service.reverseLookup('AGENT')).toEqual({ word: actRoot.words[0], root: actRoot });
    expect(service.reverseLookup('nope')).toBeUndefined();
  });

  it('searchWords 子串 + 中文释义匹配', () => {
    const service = makeService();
    expect(service.searchWords('spec').map((h) => h.word.id)).toEqual(['word_spectator']);
    expect(service.searchWords('代理人').map((h) => h.word.id)).toEqual(['word_agent']);
    expect(service.searchWords('')).toEqual([]);
  });

  it('searchRoots 子串 + 中文释义匹配', () => {
    const service = makeService();
    expect(service.searchRoots('spec')).toEqual([spectRoot]);
    expect(service.searchRoots('战争')).toEqual([bellRoot]);
    expect(service.searchRoots('')).toEqual([]);
  });

  it('字母索引只返回实际存在的字母', () => {
    const service = makeService();
    expect(service.getLetters()).toEqual(['a', 'b', 'g', 's', 'u']);
    expect(service.getRootsByLetter('a')).toEqual([actRoot]);
    expect(service.getRootsByLetter('S')).toEqual([spectRoot]);
    expect(service.getRootsByLetter('x')).toEqual([]);
  });

  it('getRootsByKind 按前缀/后缀筛选，缺省 kind 视为 root', () => {
    const service = makeService();
    expect(service.getRootsByKind('prefix')).toEqual([unRoot]);
    expect(service.getRootsByKind('suffix')).toEqual([graphRoot]);
    // root 类不包含 kind 缺省词根（spect/act/bell 均无 kind 字段），且按归一化稳定有序
    expect(service.getRootsByKind('root').map((r) => r.id)).toEqual([
      'root_act_ag',
      'root_bell',
      'root_spect',
    ]);
  });

  it('getAllRootsInOrder 按归一化词根稳定有序', () => {
    const service = makeService();
    expect(service.getAllRootsInOrder().map((r) => r.id)).toEqual([
      'root_act_ag',
      'root_bell',
      'root_graph',
      'root_spect',
      'root_un',
    ]);
  });

  it('getWordsByIds 批量取词并保留顺序、跳过缺失', () => {
    const service = makeService();
    const hits = service.getWordsByIds(['word_agent', 'missing', 'word_spectator']);
    expect(hits.map((h) => h.word.id)).toEqual(['word_agent', 'word_spectator']);
    expect(hits[0].root).toBe(actRoot);
  });

  it('getAllWords 返回全库单词', () => {
    const service = makeService();
    const words = service.getAllWords();
    expect(words.length).toBe(6); // spect(1) + act(2) + bell(1) + un(1) + graph(1)
    expect(words.map((w) => w.id)).toContain('word_agent');
    expect(words.map((w) => w.id)).toContain('word_photograph');
  });

  it('加载失败抛错', async () => {
    const service = new DictionaryService(async () => ({
      ok: false,
      status: 404,
      json: async () => ({}),
    }));
    await expect(service.load('/bad')).rejects.toThrow('404');
    expect(service.isReady()).toBe(false);
  });

  it('空词典不抛错且查询为空', () => {
    const service = makeService({ version: '1', generatedAt: '', roots: [] });
    expect(service.isReady()).toBe(true);
    expect(service.getLetters()).toEqual([]);
    expect(service.getAllRootsInOrder()).toEqual([]);
    expect(service.searchWords('x')).toEqual([]);
    expect(service.reverseLookup('x')).toBeUndefined();
  });

  it('溯源与例句中的 <br> 标签被规范化为换行符', () => {
    const rootWithBr: Root = {
      id: 'root_br',
      root: 'br',
      meaning: '测试',
      etymology: '来自拉丁语agere<br>奔走、活动',
      variants: [],
      words: [
        {
          ...makeWord('word_br1', 'br1'),
          exampleSentence: '英文原句（出处）<br>中文翻译。',
        },
      ],
    };
    const service = makeService({ version: '1', generatedAt: '', roots: [rootWithBr] });

    const root = service.getRootById('root_br');
    expect(root?.etymology).toBe('来自拉丁语agere\n奔走、活动');
    expect(root?.etymology).not.toContain('<br>');

    const word = service.getWordById('word_br1')?.word;
    expect(word?.exampleSentence).toBe('英文原句（出处）\n中文翻译。');
    expect(word?.exampleSentence).not.toContain('<br>');
  });

  it('真实样例加载并查询成功（public/data/dictionary.json）', async () => {
    const path = fileURLToPath(new URL('../../../public/data/dictionary.json', import.meta.url));
    const raw = readFileSync(path, 'utf-8');
    const service = new DictionaryService(async () => ({
      ok: true,
      status: 200,
      json: async () => JSON.parse(raw) as DictionaryData,
    }));

    await service.load('/dictionary.json');

    expect(service.isReady()).toBe(true);
    // 全量词典（492 词根），不断言具体数量，只验证加载成功且非空
    expect(service.getAllRootsInOrder().length).toBeGreaterThan(0);
    expect(service.getRootByText('act/ag')?.id).toBe('root_act_ag');
    expect(service.reverseLookup('agent')?.root.id).toBe('root_act_ag');
    // 字母索引应包含 a（act/ag 等 A 开头的词根存在），且按字母排序
    const letters = service.getLetters();
    expect(letters.length).toBeGreaterThan(0);
    expect(letters[0]).toBe('a');
  });
});
