<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useDictionaryStore } from '@/stores/dictionary';
import { useQuizScoreStore } from '@/stores/quizScore';
import { useQuiz } from '@/composables/useQuiz';
import type { Word } from '@/types/dictionary';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import EmptyState from '@/components/common/EmptyState.vue';

/** 默认一轮题量 */
const DEFAULT_QUIZ_SIZE = 10;

const dict = useDictionaryStore();
const quizScore = useQuizScoreStore();

/** 词典是否加载中 */
const isLoading = computed(() => dict.status === 'idle' || dict.status === 'loading');

/** 全库单词候选池 */
const allWords = computed<Word[]>(() =>
  dict.status === 'ready' ? dict.getAllWords() : [],
);

/** 本轮出题范围（随机抽 N 个） */
const targets = ref<Word[]>([]);

/** 是否已初始化（区分「未出题」与「已答完」） */
const initialized = ref(false);

const quiz = useQuiz(
  () => targets.value,
  () => allWords.value,
);

/** 随机抽 N 个单词作题目 */
function pickTargets(): Word[] {
  const pool = [...allWords.value];
  const size = Math.min(DEFAULT_QUIZ_SIZE, pool.length);
  for (let i = 0; i < size; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, size);
}

function startQuiz(): void {
  targets.value = pickTargets();
  initialized.value = true;
  quiz.reset();
}

function handleRestart(): void {
  startQuiz();
}

onMounted(() => {
  if (dict.status === 'idle') {
    void dict.load();
  }
});

// 一轮自测结算时落盘成绩（供进度页统计正确率）。watch 触发一次，避免重复记录
watch(
  () => quiz.isFinished.value,
  (finished) => {
    if (finished) {
      quizScore.add(quiz.result.value.correct, quiz.result.value.total);
    }
  },
);
</script>

<template>
  <div class="container quiz">
    <header class="quiz__header">
      <h1 class="serif-title">自测练习</h1>
      <p class="text-dim">看释义选单词，检验你的词根记忆</p>
    </header>

    <LoadingSpinner v-if="isLoading" label="词典加载中…" />

    <EmptyState
      v-else-if="dict.status === 'error'"
      title="词典加载失败"
      :description="dict.error ?? '请检查网络后重试'"
    >
      <button type="button" class="quiz__primary" @click="() => void dict.load()">
        重新加载
      </button>
    </EmptyState>

    <!-- 未开始：展示开始界面 -->
    <section v-else-if="!initialized" class="quiz__start">
      <div class="quiz__start-card">
        <p class="quiz__start-desc">
          每轮 {{ DEFAULT_QUIZ_SIZE }} 道题，根据中文释义选出对应单词。
        </p>
        <button type="button" class="quiz__primary" @click="startQuiz">开始自测</button>
      </div>
    </section>

    <!-- 已答完：成绩页 -->
    <section v-else-if="quiz.isFinished.value" class="quiz__result">
      <div class="quiz__result-card">
        <p class="quiz__score">
          {{ quiz.result.value.correct }} / {{ quiz.result.value.total }}
        </p>
        <p class="quiz__result-msg">
          {{
            quiz.result.value.correct === quiz.result.value.total
              ? '全部答对，太棒了！'
              : quiz.result.value.correct >= quiz.result.value.total / 2
                ? '不错，继续巩固薄弱词根。'
                : '别灰心，多复习几遍再战。'
          }}
        </p>
        <button type="button" class="quiz__primary" @click="handleRestart">再练一轮</button>
      </div>
    </section>

    <!-- 答题中 -->
    <section v-else class="quiz__playing">
      <div class="quiz__progress text-dim">
        第 {{ quiz.currentIndex.value + 1 }} / {{ quiz.questions.value.length }} 题
        · 已对 {{ quiz.correctCount.value }}
      </div>

      <div v-if="quiz.currentQuestion.value" class="quiz__card">
        <p class="quiz__stem">{{ quiz.currentQuestion.value.stem }}</p>

        <div class="quiz__options">
          <button
            v-for="option in quiz.currentQuestion.value.options"
            :key="option.wordId"
            type="button"
            class="quiz__option"
            :class="{
              'quiz__option--correct':
                quiz.isAnswered.value && option.wordId === quiz.currentQuestion.value.answerId,
              'quiz__option--wrong':
                quiz.isAnswered.value &&
                option.wordId === quiz.selectedId.value &&
                option.wordId !== quiz.currentQuestion.value.answerId,
              'quiz__option--muted':
                quiz.isAnswered.value &&
                option.wordId !== quiz.currentQuestion.value.answerId &&
                option.wordId !== quiz.selectedId.value,
            }"
            :disabled="quiz.isAnswered.value"
            @click="quiz.answer(option.wordId)"
          >
            {{ option.text }}
          </button>
        </div>

        <div class="quiz__footer">
          <p v-if="quiz.isAnswered.value" class="quiz__feedback">
            <span v-if="quiz.isCurrentCorrect.value" class="quiz__feedback--correct">✓ 答对了</span>
            <span v-else class="quiz__feedback--wrong">
              ✗ 正确答案：{{ quiz.currentQuestion.value.word.word }}
            </span>
          </p>
          <button
            v-else
            type="button"
            class="quiz__next quiz__primary"
            disabled
          >
            请选择一个答案
          </button>
          <button
            v-if="quiz.isAnswered.value"
            type="button"
            class="quiz__next quiz__primary"
            @click="quiz.next"
          >
            {{ quiz.isLast.value ? '查看成绩' : '下一题' }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.quiz {
  padding-top: 40px;
  padding-bottom: 64px;
  max-width: 560px;
}

.quiz__header {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 28px;
}

.quiz__header h1 {
  color: var(--accent);
  font-size: clamp(1.8rem, 5vw, 2.5rem);
}

.quiz__start,
.quiz__result {
  display: flex;
  justify-content: center;
}

.quiz__start-card,
.quiz__result-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  width: 100%;
  padding: 32px 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
}

.quiz__start-desc {
  color: var(--text-dim);
  text-align: center;
}

.quiz__score {
  font-family: var(--font-serif-title);
  font-size: 3rem;
  color: var(--accent);
  line-height: 1;
}

.quiz__result-msg {
  color: var(--text-dim);
}

.quiz__primary {
  min-height: 44px;
  padding: 10px 24px;
  border-radius: var(--radius);
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
  transition: filter 0.2s ease;
}

.quiz__primary:hover:not(:disabled) {
  filter: brightness(1.06);
}

.quiz__primary:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.quiz__progress {
  margin-bottom: 12px;
  font-size: 0.9rem;
}

.quiz__card {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
}

.quiz__stem {
  font-size: 1.3rem;
  font-weight: 700;
  color: var(--text);
}

.quiz__options {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.quiz__option {
  min-height: 48px;
  padding: 12px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  text-align: left;
  font-size: 1.05rem;
  color: var(--text);
  background: var(--bg);
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.quiz__option:hover:not(:disabled) {
  border-color: var(--accent);
  background: var(--bg-hover);
}

.quiz__option--correct {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 20%, transparent);
  color: var(--accent);
}

.quiz__option--wrong {
  border-color: var(--danger);
  background: color-mix(in srgb, var(--danger) 20%, transparent);
  color: var(--danger);
}

.quiz__option--muted {
  opacity: 0.5;
}

.quiz__footer {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
}

.quiz__feedback {
  text-align: center;
  font-size: 1rem;
}

.quiz__feedback--correct {
  color: var(--accent);
}

.quiz__feedback--wrong {
  color: var(--danger);
}

.quiz__next {
  width: 100%;
}
</style>
