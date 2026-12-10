<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useDictionaryStore } from '@/stores/dictionary';
import { useReviewStore } from '@/stores/review';
import type { Root, WordHit, ReviewGrade } from '@/types/dictionary';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import EmptyState from '@/components/common/EmptyState.vue';
import RootDetail from '@/components/root/RootDetail.vue';
import WordCard from '@/components/word/WordCard.vue';

const dict = useDictionaryStore();
const review = useReviewStore();

const isLoading = computed(() => dict.status === 'idle' || dict.status === 'loading');

/** 到期词根列表（按到期时间升序） */
const dueRoots = computed<Root[]>(() => {
  if (dict.status !== 'ready') return [];
  const ids = review.dueRootIds(Date.now());
  return ids
    .map((id) => dict.getRootById(id))
    .filter((r): r is Root => r !== undefined);
});

/** 当前复习到的词根索引 */
const currentIndex = ref(0);

/** 当前词根 */
const currentRoot = computed<Root | null>(() => dueRoots.value[currentIndex.value] ?? null);

/** 当前词根是否已自评（未评前隐藏衍生词，先回忆） */
const revealed = ref(false);

/** 当前词根的衍生词（转 WordHit 供 WordCard 复用） */
const currentWords = computed<WordHit[]>(() => {
  const root = currentRoot.value;
  if (!root) return [];
  return root.words.map((word) => ({ word, root }));
});

const isFinished = computed(() => currentIndex.value >= dueRoots.value.length);

/** 当前词根的复习档位说明（0=新学，1-7=第 N 次复习） */
const currentLevel = computed(() => {
  const root = currentRoot.value;
  if (!root) return 0;
  const record = review.records.find((r) => r.rootId === root.id);
  return record?.level ?? 0;
});

/** 自评：揭示衍生词 */
function reveal(): void {
  revealed.value = true;
}

/** 自评后推进到下一个词根 */
function grade(g: ReviewGrade): void {
  const root = currentRoot.value;
  if (!root) return;
  review.review(root.id, g, Date.now());
  revealed.value = false;
  currentIndex.value += 1;
}

function restart(): void {
  currentIndex.value = 0;
  revealed.value = false;
}

onMounted(() => {
  if (dict.status === 'idle') {
    void dict.load();
  }
});
</script>

<template>
  <div class="container review">
    <header class="review__header">
      <h1 class="serif-title">复习</h1>
      <p class="text-dim">按艾宾浩斯遗忘曲线，巩固已学的词根</p>
    </header>

    <LoadingSpinner v-if="isLoading" label="词典加载中…" />

    <EmptyState
      v-else-if="dict.status === 'error'"
      title="词典加载失败"
      :description="dict.error ?? '请检查网络后重试'"
    >
      <button type="button" class="review__primary" @click="() => void dict.load()">
        重新加载
      </button>
    </EmptyState>

    <!-- 无到期任务 -->
    <EmptyState
      v-else-if="dueRoots.length === 0"
      title="暂无需要复习的词根"
      description="完成每日带背后，词根会自动进入复习队列。"
    />

    <!-- 复习完毕 -->
    <EmptyState
      v-else-if="isFinished"
      title="本轮复习完成"
      description="记得牢的词根会拉长下次复习间隔，模糊的会很快再见。"
    >
      <button type="button" class="review__primary" @click="restart">再看一遍</button>
    </EmptyState>

    <!-- 复习中 -->
    <section v-else class="review__card">
      <div class="review__progress text-dim">
        第 {{ currentIndex + 1 }} / {{ dueRoots.length }} 个词根
        <span v-if="currentLevel > 0" class="review__level">第 {{ currentLevel }} 次复习</span>
      </div>

      <div class="review__body">
        <!-- 词根头部：先展示词根+含义，衍生词隐藏待回忆 -->
        <RootDetail :root="currentRoot!" />

        <!-- 自评前的提示 -->
        <div v-if="!revealed" class="review__reveal">
          <p class="text-dim">先回忆这个词根的含义，想好后展开衍生词。</p>
          <button type="button" class="review__primary" @click="reveal">展开衍生词</button>
        </div>

        <!-- 展开后的衍生词列表 -->
        <div v-else class="review__words">
          <WordCard v-for="hit in currentWords" :key="hit.word.id" :hit="hit" />
        </div>
      </div>

      <!-- 自评三档 -->
      <div class="review__grade">
        <p class="review__grade-label text-dim">这次记得怎么样？</p>
        <div class="review__grade-btns">
          <button
            type="button"
            class="review__grade-btn review__grade-btn--again"
            @click="grade('again')"
          >
            忘记
          </button>
          <button
            type="button"
            class="review__grade-btn review__grade-btn--fuzzy"
            @click="grade('fuzzy')"
          >
            模糊
          </button>
          <button
            type="button"
            class="review__grade-btn review__grade-btn--good"
            @click="grade('good')"
          >
            记得
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.review {
  padding-top: 40px;
  padding-bottom: 64px;
  max-width: 640px;
}

.review__header {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 28px;
}

.review__header h1 {
  color: var(--accent);
  font-size: clamp(1.8rem, 5vw, 2.5rem);
}

.review__card {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
}

.review__progress {
  text-align: center;
  font-size: 0.9rem;
}

.review__level {
  margin-left: 8px;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 0.78rem;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, transparent);
}

.review__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.review__reveal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 20px 12px;
  text-align: center;
}

.review__words {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.review__grade {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

.review__grade-label {
  text-align: center;
  font-size: 0.9rem;
}

.review__grade-btns {
  display: flex;
  gap: 10px;
}

.review__grade-btn {
  flex: 1;
  min-height: 44px;
  border-radius: var(--radius);
  font-weight: 700;
  border: 1px solid var(--border);
  transition:
    filter 0.2s ease,
    transform 0.1s ease;
}

.review__grade-btn:hover {
  filter: brightness(1.06);
}

.review__grade-btn:active {
  transform: scale(0.98);
}

.review__grade-btn--again {
  color: var(--danger);
  background: color-mix(in srgb, var(--danger) 12%, transparent);
}

.review__grade-btn--fuzzy {
  color: var(--text);
  background: var(--bg);
}

.review__grade-btn--good {
  color: #0f2a24;
  background: var(--accent);
  border-color: var(--accent);
}

.review__primary {
  min-height: 44px;
  padding: 10px 24px;
  border-radius: var(--radius);
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
  transition: filter 0.2s ease;
}

.review__primary:hover {
  filter: brightness(1.06);
}
</style>
