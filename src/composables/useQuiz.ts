/**
 * 自测答题状态机（composables 层）。
 *
 * 编排 quizGenerator 生成题目，管理一轮答题的进度、作答、评分与重开。
 * 不直接依赖 store，输入目标词与候选池由调用方（QuizView）传入。
 */
import { computed, ref } from 'vue';
import type { Word } from '@/types/dictionary';
import { generateQuiz, type QuizConfig, type QuizQuestion } from '@/services/quizGenerator';

export interface QuizResult {
  /** 作答总数 */
  total: number;
  /** 答对数 */
  correct: number;
}

/**
 * 自测组合式函数。
 *
 * @param targets 出题范围（目标单词）
 * @param candidates 候选池（干扰项来源，通常为全库单词）
 * @param config 生成配置（可注入固定 random 复现）
 */
export function useQuiz(targets: Word[], candidates: Word[], config: QuizConfig = {}) {
  const questions = ref<QuizQuestion[]>(generateQuiz(targets, candidates, config));
  const currentIndex = ref(0);
  /** 当前题已选中的选项 id（null 表示未作答） */
  const selectedId = ref<string | null>(null);
  /** 每题作答记录：选中 id（用于结算统计） */
  const answers = ref<string[]>(Array(questions.value.length).fill(''));

  const currentQuestion = computed<QuizQuestion | null>(
    () => questions.value[currentIndex.value] ?? null,
  );

  const isAnswered = computed(() => selectedId.value !== null);
  const isLast = computed(() => currentIndex.value === questions.value.length - 1);
  const isFinished = computed(() => currentIndex.value >= questions.value.length);

  /** 答对数量 */
  const correctCount = computed(
    () =>
      questions.value.filter((q, i) => q.answerId === answers.value[i]).length,
  );

  const result = computed<QuizResult>(() => ({
    total: questions.value.length,
    correct: correctCount.value,
  }));

  /** 是否答对当前题 */
  const isCurrentCorrect = computed(() => {
    const q = currentQuestion.value;
    return q !== null && selectedId.value === q.answerId;
  });

  /**
   * 作答当前题。重复作答忽略（已答定后不可更改，保证评分一致）。
   */
  function answer(optionId: string): void {
    if (selectedId.value !== null) {
      return;
    }
    selectedId.value = optionId;
    answers.value[currentIndex.value] = optionId;
  }

  /** 进入下一题（或标记完成）。 */
  function next(): void {
    if (currentIndex.value < questions.value.length - 1) {
      currentIndex.value += 1;
      selectedId.value = null;
    } else {
      currentIndex.value = questions.value.length; // 完成态
    }
  }

  /** 重开一轮：重新生成题目并复位进度。 */
  function reset(): void {
    questions.value = generateQuiz(targets, candidates, config);
    answers.value = Array(questions.value.length).fill('');
    currentIndex.value = 0;
    selectedId.value = null;
  }

  return {
    questions,
    currentIndex,
    currentQuestion,
    selectedId,
    isAnswered,
    isLast,
    isFinished,
    isCurrentCorrect,
    correctCount,
    result,
    answer,
    next,
    reset,
  };
}
