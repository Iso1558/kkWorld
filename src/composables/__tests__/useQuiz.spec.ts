import { describe, expect, it } from 'vitest';
import { useQuiz } from '../useQuiz';
import type { Word } from '@/types/dictionary';

function makeWord(id: string, word: string, meaning: string): Word {
  return {
    id,
    word,
    phonetic: '',
    pos: 'n.',
    meaning,
    breakdown: '',
    mnemonic: '',
    collocations: [],
    exampleSentence: '',
    exampleSource: '',
    notes: '',
  };
}

const fixedRandom = () => 0.5;

const targets = [
  makeWord('word_agent', 'agent', '代理人'),
  makeWord('word_biology', 'biology', '生物学'),
];

const candidates = [
  ...targets,
  makeWord('word_photograph', 'photograph', '照片'),
  makeWord('word_run', 'run', '跑'),
  makeWord('word_quick', 'quick', '快的'),
];

describe('useQuiz', () => {
  it('初始化生成一轮题目，停在第一题', () => {
    const q = useQuiz(targets, candidates, { random: fixedRandom });
    expect(q.questions.value).toHaveLength(2);
    expect(q.currentIndex.value).toBe(0);
    expect(q.currentQuestion.value?.answerId).toBe('word_agent');
    expect(q.isAnswered.value).toBe(false);
    expect(q.isFinished.value).toBe(false);
  });

  it('作答后锁定，重复作答不生效', () => {
    const q = useQuiz(targets, candidates, { random: fixedRandom });
    const correctId = q.currentQuestion.value!.answerId;
    q.answer(correctId);
    expect(q.selectedId.value).toBe(correctId);
    expect(q.isCurrentCorrect.value).toBe(true);

    // 再次作答另一选项应被忽略
    const otherId = q.currentQuestion.value!.options.find(
      (o) => o.wordId !== correctId,
    )!.wordId;
    q.answer(otherId);
    expect(q.selectedId.value).toBe(correctId);
  });

  it('答错判定 isCurrentCorrect 为 false', () => {
    const q = useQuiz(targets, candidates, { random: fixedRandom });
    const wrongId = q.currentQuestion.value!.options.find(
      (o) => o.wordId !== q.currentQuestion.value!.answerId,
    )!.wordId;
    q.answer(wrongId);
    expect(q.isCurrentCorrect.value).toBe(false);
  });

  it('next 推进到下一题并清空选中', () => {
    const q = useQuiz(targets, candidates, { random: fixedRandom });
    q.answer(q.currentQuestion.value!.answerId);
    q.next();
    expect(q.currentIndex.value).toBe(1);
    expect(q.selectedId.value).toBeNull();
    expect(q.currentQuestion.value?.answerId).toBe('word_biology');
  });

  it('最后一题 next 后进入完成态', () => {
    const q = useQuiz(targets, candidates, { random: fixedRandom });
    q.answer(q.currentQuestion.value!.answerId);
    q.next();
    q.answer(q.currentQuestion.value!.answerId);
    q.next();
    expect(q.isFinished.value).toBe(true);
    expect(q.result.value).toEqual({ total: 2, correct: 2 });
  });

  it('统计答对数量正确', () => {
    const q = useQuiz(targets, candidates, { random: fixedRandom });
    // 第一题答错
    const wrongId = q.currentQuestion.value!.options.find(
      (o) => o.wordId !== q.currentQuestion.value!.answerId,
    )!.wordId;
    q.answer(wrongId);
    q.next();
    // 第二题答对
    q.answer(q.currentQuestion.value!.answerId);
    q.next();
    expect(q.result.value).toEqual({ total: 2, correct: 1 });
  });

  it('reset 重开一轮并复位', () => {
    const q = useQuiz(targets, candidates, { random: fixedRandom });
    q.answer(q.currentQuestion.value!.answerId);
    q.next();
    q.reset();
    expect(q.currentIndex.value).toBe(0);
    expect(q.selectedId.value).toBeNull();
    expect(q.isFinished.value).toBe(false);
    expect(q.correctCount.value).toBe(0);
  });
});
