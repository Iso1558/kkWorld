<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useDictionaryStore } from '@/stores/dictionary';
import { useDailyPlanStore } from '@/stores/dailyPlan';
import { useReviewStore } from '@/stores/review';
import { useSettingsStore } from '@/stores/settings';
import { todayStr } from '@/utils/date';
import type { Root } from '@/types/dictionary';
import DailyPlanSection from '@/components/plan/DailyPlanSection.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import EmptyState from '@/components/common/EmptyState.vue';

const router = useRouter();
const dict = useDictionaryStore();
const plan = useDailyPlanStore();
const review = useReviewStore();
const settings = useSettingsStore();

const isLoading = computed(() => dict.status === 'idle' || dict.status === 'loading');

/** 今日待背词根：词典就绪后按累积完成集合切分（依赖 status 变化触发重算） */
const today = computed<Root[]>(() => {
  if (dict.status !== 'ready') {
    return [];
  }
  return plan.getTodayRoots(dict.getAllRootsInOrder(), settings.dailyCount);
});

// 进入首页仅更新跨天日期标记，不吞未完成批次（架构 §4.1 规则 2）
onMounted(() => plan.markActive(todayStr()));

function handleComplete(): void {
  const batch = today.value;
  if (batch.length === 0) {
    return;
  }
  plan.completeToday(batch);
  // 完成带背后，将当天词根加入艾宾浩斯复习队列
  const now = Date.now();
  for (const root of batch) {
    review.enqueueRoot(root.id, now);
  }
  // 跳转到完成页（展示鼓励语 + 复习 + 继续学习）
  void router.push('/complete');
}

function handleRetry(): void {
  void dict.load();
}
</script>

<template>
  <div class="container home">
    <section class="home__hero">
      <h1 class="home__title serif-title">今天，掌握 {{ settings.dailyCount }} 个词根</h1>
      <p class="home__subtitle text-dim">词根词缀，串起一整族单词</p>
    </section>

    <LoadingSpinner v-if="isLoading" label="词典加载中…" />

    <EmptyState
      v-else-if="dict.status === 'error'"
      title="词典加载失败"
      :description="dict.error ?? '请检查网络后重试'"
    >
      <button type="button" class="home__retry" @click="handleRetry">重新加载</button>
    </EmptyState>

    <EmptyState
      v-else-if="today.length === 0"
      title="今日词根已学完"
      description="坚持就是胜利，明天继续积累。"
    />

    <DailyPlanSection v-else :roots="today" @complete="handleComplete" />
  </div>
</template>

<style scoped>
.home {
  padding-top: 48px;
  padding-bottom: 64px;
}

.home__hero {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 32px;
}

.home__title {
  font-size: clamp(2rem, 6vw, 3.5rem);
  line-height: 1.15;
  color: var(--accent);
  overflow-wrap: anywhere;
}

.home__subtitle {
  font-size: 1.05rem;
}

.home__retry {
  min-height: 44px;
  padding: 10px 22px;
  border-radius: var(--radius);
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
  transition: filter 0.2s ease;
}

.home__retry:hover {
  filter: brightness(1.06);
}

.home__retry:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* 移动端：卡片左右各留 15px（覆盖全局 container 的 16px padding） */
@media (max-width: 767px) {
  .home {
    padding-inline: 15px;
  }
}
</style>
