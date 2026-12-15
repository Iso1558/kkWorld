/**
 * 词典数据契约（唯一 Schema 权威来源）。
 *
 * 严格对应 PRD 4.2 Schema，任何词根/单词字段不可删减、不可改名、不可改型（宪法铁律 1）。
 * 本文件仅做类型声明，不含运行时逻辑（宪法 §1.2：types 层禁止运行时逻辑）。
 */

/** 词根种类（二期前后缀查询预留，当前数据默认 'root'） */
export type RootKind = 'root' | 'prefix' | 'suffix';

/** 主题模式 */
export type Theme = 'dark' | 'light';

/** 单词词根词缀切分片段类型 */
export type WordSegmentKind = 'root' | 'prefix' | 'suffix' | 'other';

/**
 * 单词的单个词根/词缀切分片段（三期切词功能，可选）。
 * 所有片段按序拼接严格等于原词（大小写不敏感），由 scripts/generate_segments.py 生成。
 */
export interface WordSegment {
  /** 片段文本（取自原词，各段拼接等于原词） */
  text: string;
  /** 片段类型 */
  kind: WordSegmentKind;
  /** 含义说明（可缺省） */
  meaning?: string;
}

/** 衍生词 */
export interface Word {
  /** 全库唯一 id，形如 `word_agent`（不带词根前缀） */
  id: string;
  /** 单词文本（发音朗读对象，勿用音标字符串） */
  word: string;
  /** 音标 */
  phonetic: string;
  /** 词性 */
  pos: string;
  /** 释义 */
  meaning: string;
  /** 【词根词缀】拆解 */
  breakdown: string;
  /** 【助记】 */
  mnemonic: string;
  /** 【固定搭配】 */
  collocations: string[];
  /** 【真题原句】 */
  exampleSentence: string;
  /** 出处 */
  exampleSource: string;
  /** 【补充注意】 */
  notes: string;
  /** 词根词缀切分片段（三期切词功能，可选；无此字段或长度 <2 时不展示切词） */
  segments?: WordSegment[];
}

/** 词根 */
export interface Root {
  /** 全库唯一 id，形如 `root_act_ag`（slug 化） */
  id: string;
  /** 词根本身 */
  root: string;
  /** 含义 */
  meaning: string;
  /** 溯源故事 */
  etymology: string;
  /** 词缀变体 */
  variants: string[];
  /** 衍生词列表 */
  words: Word[];
  /** 词根种类（二期前后缀查询预留，可选） */
  kind?: RootKind;
  /** 讲义中出现顺序（1 起，供每日带背稳定排序，可选） */
  order?: number;
}

/** 词典数据根结构（对应 public/data/dictionary.json） */
export interface DictionaryData {
  version: string;
  generatedAt: string;
  roots: Root[];
  /** 样例数据管线附带的统计字段（可选，不影响运行时） */
  totalRoots?: number;
  whitelistCount?: number;
}

/** 单词反查/搜索命中，携带所属词根便于跳转 */
export interface WordHit {
  word: Word;
  root: Root;
}

/** 应用设置（key: raa:settings） */
export interface Settings {
  theme: Theme;
  /** 每日带背词根数，默认 3，可配置 */
  dailyCount: number;
  /** 是否自动读单词 */
  autoPronounce: boolean;
}

/** 生词本收藏项（key: raa:favorites） */
export interface Favorite {
  wordId: string;
  /** 冗余，便于跳转词根 */
  rootId: string;
  /** 收藏时间戳，用于按收藏时间排序 */
  addedAt: number;
}

/** 每日完成日志条目 */
export interface CompletionLogEntry {
  /** YYYY-MM-DD */
  date: string;
  rootIds: string[];
}

/** 每日带背状态（key: raa:dailyPlan） */
export interface DailyPlanState {
  /** 已学完的词根（有序累积） */
  completedRootIds: string[];
  /** 每日日志，二期统计直接复用 */
  completionLog: CompletionLogEntry[];
  /** YYYY-MM-DD，用于跨天判断 */
  lastActiveDate: string;
}

/** 复习自评三档（二期艾宾浩斯复习） */
export type ReviewGrade = 'good' | 'fuzzy' | 'again';

/** 复习评分记录（二期） */
export interface ReviewScore {
  at: number;
  grade: ReviewGrade;
}

/** 艾宾浩斯复习记录（二期，key: raa:review，以词根为单位） */
export interface ReviewRecord {
  rootId: string;
  /** 遗忘曲线档位 0..7 */
  level: number;
  /** 下次复习时间戳（毫秒） */
  nextReviewAt: number;
  /** 上次复习时间戳（毫秒），未复习过为 0 */
  lastReviewedAt: number;
  history: ReviewScore[];
}

/** 有道增强数据：单个单词的补充信息（二期离线预拉取） */
export interface WordEnrichment {
  word: string;
  /** 英式音标 */
  ukphone?: string;
  /** 美式音标 */
  usphone?: string;
  /** 英文词缀拆解（如 photo- + -graph） */
  etymEn?: string;
  /** 中文词源故事（含词根意思） */
  etymZh?: string;
  /** 常用搭配 */
  phrases?: { phrase: string; meaning: string }[];
  /** 双语例句 */
  examples?: { en: string; zh: string }[];
}

/** 有道增强数据根结构（对应 public/data/youdao-enrich.json，word -> enrichment） */
export type YoudaoEnrichmentMap = Record<string, WordEnrichment>;

/** 单词音节切分数据（对应 public/data/syllables.json，word -> 音节列表） */
export interface SyllableEntry {
  /** 音节字母列表（如 ['u', 'ten', 'sil']） */
  syllables: string[];
  /** CMU 音素序列（含重音标记，如 ['Y','UW0','T',...]），规则兜底词无此字段 */
  phones?: string[];
  /** 每个音节对应的音素索引区间（与 syllables 等长），用于切片发音 */
  syllablePhones?: number[][];
}

export type SyllableMap = Record<string, SyllableEntry>;

/** 单词音节发音时间戳（对应 public/data/syllable_times.json，word -> 时间戳） */
export interface SyllableTimeEntry {
  /** 每个音节的 [start, end] 秒，与 syllables 等长 */
  times: [number, number][];
  /** 整词音频总时长（秒） */
  total: number;
}

export type SyllableTimeMap = Record<string, SyllableTimeEntry>;

/** 一轮自测成绩（二期统计，key: raa:quiz） */
export interface QuizScoreRecord {
  /** 完成时间戳（毫秒） */
  at: number;
  /** 答对数 */
  correct: number;
  /** 题总数 */
  total: number;
}

/** 每日学习曲线数据点（二期统计） */
export interface DailyProgressPoint {
  /** YYYY-MM-DD */
  date: string;
  /** 截至当日累计完成的词根数 */
  cumulativeRoots: number;
  /** 当日新完成的词根数 */
  newRoots: number;
}
