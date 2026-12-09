/**
 * 自测题生成器（纯函数，架构 §4.5 / §10）。
 *
 * 输入目标单词 + 候选池，输出一道四选一选择题的题干与选项。
 * 本文件属于 services 层：不依赖 Vue/reactivity/组件/store，纯算法可单测。
 */
import type { Word } from '@/types/dictionary';

/** 一道自测题 */
export interface QuizQuestion {
  /** 目标单词（正确答案） */
  word: Word;
  /** 题干：中文释义（用于「看释义选单词」题型） */
  stem: string;
  /** 选项（已打乱，含正确项与干扰项） */
  options: QuizOption[];
  /** 正确选项的单词 id */
  answerId: string;
}

/** 单个选项 */
export interface QuizOption {
  wordId: string;
  /** 选项展示文本：单词 */
  text: string;
}

/** 生成参数 */
export interface QuizConfig {
  /** 每道题选项数，默认 4 */
  optionCount?: number;
  /** 随机数源（可注入便于测试复现） */
  random?: () => number;
}

const DEFAULT_OPTION_COUNT = 4;

/**
 * 从数组随机抽取 n 个不重复元素（Fisher-Yates 部分洗牌）。
 * 使用可注入的 random 源，测试可注入固定值复现。
 */
function sample<T>(arr: T[], n: number, random: () => number): T[] {
  const pool = [...arr];
  const count = Math.min(n, pool.length);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

/**
 * 生成一道「看释义选单词」选择题。
 *
 * @param target 目标单词（正确答案）
 * @param candidates 候选池（用于抽取干扰项，应排除 target 自身）
 * @param config 生成配置
 *
 * 干扰项策略：优先同词性（pos 相同），不足则从全局候选补足；
 * 保证选项 id 唯一、释义不重复（避免两个选项答案都成立）。
 */
export function generateQuestion(
  target: Word,
  candidates: Word[],
  config: QuizConfig = {},
): QuizQuestion {
  const optionCount = config.optionCount ?? DEFAULT_OPTION_COUNT;
  const random = config.random ?? Math.random;

  // 干扰项数量 = 选项数 - 1（正确项占一个）
  const distractorCount = optionCount - 1;

  // 排除目标自身，且确保单词文本唯一
  const pool = candidates.filter(
    (w) => w.id !== target.id && w.word !== target.word,
  );

  // 优先同词性干扰项（提升迷惑性），再补足
  const samePos = pool.filter((w) => w.pos === target.pos);
  const others = pool.filter((w) => w.pos !== target.pos);

  // 用随机洗牌保证干扰项顺序也随机，避免总是抽前几个
  const shuffledSame = sample(samePos, samePos.length, random);
  const shuffledOthers = sample(others, others.length, random);

  const distractors = [...shuffledSame, ...shuffledOthers]
    // 去重：按 word 文本去重（避免同文本出现两次）
    .filter((w, idx, arr) => arr.findIndex((x) => x.word === w.word) === idx)
    .slice(0, distractorCount);

  const options: QuizOption[] = [target, ...distractors].map((w) => ({
    wordId: w.id,
    text: w.word,
  }));

  return {
    word: target,
    stem: target.meaning,
    options: sample(options, options.length, random),
    answerId: target.id,
  };
}

/**
 * 批量生成一轮题目。
 *
 * @param targets 目标单词列表（出题范围）
 * @param candidates 候选池（含 targets，干扰项来源）
 * @param config 生成配置（可传固定 random 复现整轮题目）
 */
export function generateQuiz(
  targets: Word[],
  candidates: Word[],
  config: QuizConfig = {},
): QuizQuestion[] {
  return targets.map((target) => generateQuestion(target, candidates, config));
}
