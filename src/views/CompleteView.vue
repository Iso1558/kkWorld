<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useDictionaryStore } from '@/stores/dictionary';
import { useDailyPlanStore } from '@/stores/dailyPlan';
import { pickEncouragement } from '@/services/encouragementService';
import type { Root, WordHit, ReviewGrade } from '@/types/dictionary';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import RootDetail from '@/components/root/RootDetail.vue';
import WordCard from '@/components/word/WordCard.vue';

const router = useRouter();
const dict = useDictionaryStore();
const plan = useDailyPlanStore();

const isLoading = computed(() => dict.status === 'idle' || dict.status === 'loading');

/** 今日累计已学词根（点「完成」时累计的记录） */
const todayRoots = computed<Root[]>(() => {
  if (dict.status !== 'ready') return [];
  return plan
    .getTodayLearnedRootIds()
    .map((id) => dict.getRootById(id))
    .filter((r): r is Root => r !== undefined);
});

/** 鼓励语：进入页面时随机抽取一句并固定（本次访问内不跳变） */
const encouragement = ref('');
onMounted(() => {
  encouragement.value = pickEncouragement();
  if (dict.status === 'idle') {
    void dict.load();
  }
});

// —— 复习流程（内嵌）——
const reviewing = ref(false);
const reviewIndex = ref(0);
const revealed = ref(false);
const reviewDone = ref(false);

const reviewCurrent = computed<Root | null>(() => todayRoots.value[reviewIndex.value] ?? null);

const reviewWords = computed<WordHit[]>(() => {
  const root = reviewCurrent.value;
  if (!root) return [];
  return root.words.map((word) => ({ word, root }));
});

function startReview(): void {
  reviewing.value = true;
  reviewIndex.value = 0;
  revealed.value = false;
  reviewDone.value = false;
}

function reveal(): void {
  revealed.value = true;
}

function grade(_g: ReviewGrade): void {
  revealed.value = false;
  if (reviewIndex.value + 1 >= todayRoots.value.length) {
    reviewDone.value = true;
    reviewing.value = false;
    return;
  }
  reviewIndex.value += 1;
}

/** 继续学习下一轮：回首页，getTodayRoots 自然切到下一批未学词根 */
function continueNextRound(): void {
  void router.push('/');
}
</script>

<template>
  <div class="container complete">
    <LoadingSpinner v-if="isLoading" label="词典加载中…" />

    <template v-else>
      <!-- 完成态主卡片 -->
      <section class="complete__hero">
        <div class="complete__badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
        </div>
        <h1 class="complete__title serif-title">今日学习完成</h1>
        <p class="complete__encouragement">{{ encouragement }}</p>
        <p class="complete__meta text-dim">
          今日已学 {{ todayRoots.length }} 个词根
        </p>
      </section>

      <!-- 复习流程 -->
      <section v-if="reviewing" class="complete__review">
        <div class="complete__review-head">
          <span class="text-dim">第 {{ reviewIndex + 1 }} / {{ todayRoots.length }} 个词根</span>
        </div>

        <div class="complete__review-card">
          <RootDetail :root="reviewCurrent!" />

          <div v-if="!revealed" class="complete__reveal">
            <p class="text-dim">先回忆这个词根的含义，想好后展开衍生词。</p>
            <button type="button" class="complete__primary" @click="reveal">展开衍生词</button>
          </div>

          <div v-else class="complete__words">
            <WordCard v-for="hit in reviewWords" :key="hit.word.id" :hit="hit" />
          </div>

          <div v-if="revealed" class="complete__grade">
            <button type="button" class="complete__grade-btn complete__grade-btn--again" @click="grade('again')">忘记</button>
            <button type="button" class="complete__grade-btn complete__grade-btn--fuzzy" @click="grade('fuzzy')">模糊</button>
            <button type="button" class="complete__grade-btn complete__grade-btn--good" @click="grade('good')">记得</button>
          </div>
        </div>
      </section>

      <!-- 复习完成提示 -->
      <section v-else-if="reviewDone" class="complete__review-done">
        <p class="complete__encouragement">今日词根复习完毕，记得牢的明天再见。</p>
      </section>

      <!-- 操作区 -->
      <section class="complete__actions">
        <button
          v-if="!reviewing && !reviewDone && todayRoots.length > 0"
          type="button"
          class="complete__primary"
          @click="startReview"
        >
          复习今日词根
        </button>

        <button
          type="button"
          class="complete__secondary"
          @click="continueNextRound"
        >
          继续学习下一轮
        </button>
      </section>
    </template>
  </div>
</template>

<style scoped>
.complete {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 28px;
  padding-top: 56px;
  padding-bottom: 72px;
  max-width: 640px;
}

.complete__hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
}

.complete__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 80px;
  height: 80px;
  border-radius: 50%;
  color: #0f2a24;
  background: var(--accent);
  box-shadow: var(--shadow);
}

.complete__title {
  font-size: clamp(1.8rem, 5vw, 2.5rem);
  color: var(--accent);
}

.complete__encouragement {
  max-width: 420px;
  font-size: 1.05rem;
  line-height: 1.6;
  color: var(--text);
}

.complete__meta {
  font-size: 0.9rem;
}

.complete__review {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.complete__review-head {
  text-align: center;
  font-size: 0.9rem;
}

.complete__review-card {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
}

.complete__reveal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 20px 12px;
  text-align: center;
}

.complete__words {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.complete__grade {
  display: flex;
  gap: 10px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

.complete__grade-btn {
  flex: 1;
  min-height: 44px;
  border-radius: var(--radius);
  font-weight: 700;
  border: 1px solid var(--border);
  transition:
    filter 0.2s ease,
    transform 0.1s ease;
}

.complete__grade-btn:hover {
  filter: brightness(1.06);
}

.complete__grade-btn:active {
  transform: scale(0.98);
}

.complete__grade-btn--again {
  color: var(--danger);
  background: color-mix(in srgb, var(--danger) 12%, transparent);
}

.complete__grade-btn--fuzzy {
  color: var(--text);
  background: var(--bg);
}

.complete__grade-btn--good {
  color: #0f2a24;
  background: var(--accent);
  border-color: var(--accent);
}

.complete__review-done {
  text-align: center;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
}

.complete__actions {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: 100%;
  max-width: 320px;
}

.complete__primary {
  width: 100%;
  min-height: 48px;
  padding: 12px 24px;
  border-radius: var(--radius);
  font-size: 1rem;
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
  transition: filter 0.2s ease;
}

.complete__primary:hover {
  filter: brightness(1.06);
}

.complete__primary:focus-visible,
.complete__secondary:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.complete__secondary {
  width: 100%;
  min-height: 48px;
  padding: 12px 24px;
  border-radius: var(--radius);
  font-size: 1rem;
  font-weight: 700;
  color: var(--accent);
  background: transparent;
  border: 1px solid var(--accent);
  transition:
    filter 0.2s ease,
    background-color 0.2s ease;
}

.complete__secondary:hover {
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}
</style>
