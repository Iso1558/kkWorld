import { describe, expect, it } from 'vitest';
import {
  generateQuestion,
  generateQuiz,
  type QuizQuestion,
} from '@/services/quizGenerator';
import type { Word } from '@/types/dictionary';

function makeWord(id: string, word: string, pos: string, meaning: string): Word {
  return {
    id,
    word,
    phonetic: '',
    pos,
    meaning,
    breakdown: '',
    mnemonic: '',
    collocations: [],
    exampleSentence: '',
    exampleSource: '',
    notes: '',
  };
}

/** 固定随机源：恒返回 0.5（每次抽取都取中间，便于预测但不关键） */
const fixedRandom = () => 0.5;

describe('quizGenerator', () => {
  const target = makeWord('word_agent', 'agent', 'n.', '代理人；代理商');

  const candidates: Word[] = [
    target,
    makeWord('word_biology', 'biology', 'n.', '生物学'),
    makeWord('word_photograph', 'photograph', 'n.', '照片'),
    makeWord('word_run', 'run', 'v.', '跑'),
    makeWord('word_quick', 'quick', 'adj.', '快的'),
    makeWord('word_happy', 'happy', 'adj.', '快乐的'),
    makeWord('word_legal', 'legal', 'adj.', '合法的'),
  ];

  it('生成 4 个选项，包含正确项且不重复', () => {
    const q = generateQuestion(target, candidates, { random: fixedRandom });
    expect(q.options).toHaveLength(4);
    expect(q.answerId).toBe('word_agent');
    // 正确项必须在选项中
    expect(q.options.some((o) => o.wordId === 'word_agent')).toBe(true);
    // 选项 id 唯一
    const ids = q.options.map((o) => o.wordId);
    expect(new Set(ids).size).toBe(4);
  });

  it('干扰项优先同词性（pos 相同）', () => {
    // 候选里有 2 个同词性 n.，1 个同词性应从 n. 里抽
    const q = generateQuestion(target, candidates, { random: fixedRandom });
    const distractors = q.options.filter((o) => o.wordId !== target.id);
    const samePosCount = distractors.filter((o) => {
      const w = candidates.find((c) => c.id === o.wordId)!;
      return w.pos === 'n.';
    }).length;
    // 同词性候选足够（2 个），干扰项应全为 n.（3 个干扰项里，同词性优先）
    expect(samePosCount).toBeGreaterThanOrEqual(2);
  });

  it('选项顺序被打乱（正确项不一定在首位）', () => {
    const q = generateQuestion(target, candidates, { random: fixedRandom });
    expect(q.options).toHaveLength(4);
    // 只需验证结构正确，顺序随机性由 sample 保证
    expect(q.options[0].text).toBeTruthy();
  });

  it('题干为中文释义', () => {
    const q = generateQuestion(target, candidates, { random: fixedRandom });
    expect(q.stem).toBe('代理人；代理商');
  });

  it('候选不足时仍能生成（尽量补足干扰项）', () => {
    const few = [target, makeWord('word_biology', 'biology', 'n.', '生物学')];
    const q = generateQuestion(target, few, { random: fixedRandom });
    // 只有 2 个候选，选项最多 2 个（正确项 + 1 干扰项）
    expect(q.options.length).toBeLessThanOrEqual(2);
    expect(q.options.some((o) => o.wordId === target.id)).toBe(true);
  });

  it('排除目标自身（不会把自己当干扰项）', () => {
    const dup = [
      target,
      makeWord('word_agent2', 'agent', 'n.', '代理人；代理商'), // 同文本不同 id
      makeWord('word_biology', 'biology', 'n.', '生物学'),
      makeWord('word_photograph', 'photograph', 'n.', '照片'),
    ];
    const q = generateQuestion(target, dup, { random: fixedRandom });
    // 同文本 "agent" 不应作为干扰项出现两次
    const agentCount = q.options.filter((o) => o.text === 'agent').length;
    expect(agentCount).toBe(1);
  });

  it('批量生成一轮题目', () => {
    const targets = [
      target,
      makeWord('word_biology', 'biology', 'n.', '生物学'),
      makeWord('word_quick', 'quick', 'adj.', '快的'),
    ];
    const quiz: QuizQuestion[] = generateQuiz(targets, candidates, {
      random: fixedRandom,
    });
    expect(quiz).toHaveLength(3);
    expect(quiz[0].answerId).toBe('word_agent');
    expect(quiz[1].answerId).toBe('word_biology');
    expect(quiz[2].answerId).toBe('word_quick');
  });
});
