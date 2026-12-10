<script setup lang="ts">
import { computed, onMounted } from 'vue';
import VChart from 'vue-echarts';
import '@/plugins/echarts';
import { useDictionaryStore } from '@/stores/dictionary';
import { useDailyPlanStore } from '@/stores/dailyPlan';
import { useReviewStore } from '@/stores/review';
import { useQuizScoreStore } from '@/stores/quizScore';
import { useSettingsStore } from '@/stores/settings';
import {
  buildDailyProgress,
  computeMasteredWords,
  computeQuizAccuracy,
  computeReviewDistribution,
  computeStudyDays,
} from '@/services/statsService';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import EmptyState from '@/components/common/EmptyState.vue';

const dict = useDictionaryStore();
const plan = useDailyPlanStore();
const review = useReviewStore();
const quizScore = useQuizScoreStore();
const settings = useSettingsStore();

const isLoading = computed(() => dict.status === 'idle' || dict.status === 'loading');

// —— 概览指标 ——
const studyDays = computed(() => computeStudyDays(plan.state.completionLog));
const masteredRoots = computed(() => plan.state.completedRootIds.length);
const masteredWords = computed(() =>
  dict.status === 'ready'
    ? computeMasteredWords(dict.getAllRootsInOrder(), plan.state.completedRootIds)
    : 0,
);
const quizAccuracy = computed(() => computeQuizAccuracy(quizScore.records));
const reviewTotal = computed(() => review.records.length);
const reviewDueCount = computed(() => review.dueCount(Date.now()));

// —— 图表数据 ——
const dailyProgress = computed(() => buildDailyProgress(plan.state.completionLog));
const reviewDist = computed(() => computeReviewDistribution(review.records));

// 主题相关颜色（从 CSS 变量读取，响应深浅色切换）
const isDark = computed(() => settings.theme === 'dark');
const chartColors = computed(() => ({
  text: isDark.value ? '#9aa0a8' : '#6b6b6b',
  line: isDark.value ? '#5fb3a1' : '#2e8b7a',
  bar: isDark.value ? '#e0a458' : '#c07b2a',
  axis: isDark.value ? '#2b333f' : '#e5e1d8',
}));

// 学习曲线折线图配置
const dailyProgressOption = computed(() => {
  const points = dailyProgress.value;
  return {
    backgroundColor: 'transparent',
    textStyle: { color: chartColors.value.text },
    grid: { left: 40, right: 16, top: 24, bottom: 28 },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: points.map((p) => p.date.slice(5)), // MM-DD
      axisLine: { lineStyle: { color: chartColors.value.axis } },
      axisLabel: { color: chartColors.value.text },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLine: { show: false },
      splitLine: { lineStyle: { color: chartColors.value.axis } },
      axisLabel: { color: chartColors.value.text },
    },
    series: [
      {
        name: '累计词根',
        type: 'line',
        data: points.map((p) => p.cumulativeRoots),
        smooth: true,
        symbolSize: 6,
        lineStyle: { color: chartColors.value.line, width: 2 },
        itemStyle: { color: chartColors.value.line },
        areaStyle: { color: 'rgba(95, 179, 161, 0.12)' },
      },
    ],
  };
});

// 复习档位分布柱状图配置
const reviewDistOption = computed(() => {
  const dist = reviewDist.value;
  return {
    backgroundColor: 'transparent',
    textStyle: { color: chartColors.value.text },
    grid: { left: 40, right: 16, top: 24, bottom: 28 },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: dist.byLevel.map((_, i) => `L${i}`),
      axisLine: { lineStyle: { color: chartColors.value.axis } },
      axisLabel: { color: chartColors.value.text },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLine: { show: false },
      splitLine: { lineStyle: { color: chartColors.value.axis } },
      axisLabel: { color: chartColors.value.text },
    },
    series: [
      {
        name: '词根数',
        type: 'bar',
        data: dist.byLevel,
        barWidth: '55%',
        itemStyle: { color: chartColors.value.bar, borderRadius: [4, 4, 0, 0] },
      },
    ],
  };
});

onMounted(() => {
  if (dict.status === 'idle') {
    void dict.load();
  }
});
</script>

<template>
  <div class="container progress">
    <header class="progress__header">
      <h1 class="serif-title">学习进度</h1>
      <p class="text-dim">坚持每天积累，见证词根的成长</p>
    </header>

    <LoadingSpinner v-if="isLoading" label="词典加载中…" />

    <EmptyState
      v-else-if="dict.status === 'error'"
      title="词典加载失败"
      :description="dict.error ?? '请检查网络后重试'"
    >
      <button type="button" class="progress__btn" @click="() => void dict.load()">重新加载</button>
    </EmptyState>

    <template v-else>
      <!-- 概览指标卡 -->
      <section class="progress__overview">
        <div class="progress__card">
          <p class="progress__metric">{{ studyDays }}</p>
          <p class="progress__label">学习天数</p>
        </div>
        <div class="progress__card">
          <p class="progress__metric">{{ masteredRoots }}</p>
          <p class="progress__label">掌握词根</p>
        </div>
        <div class="progress__card">
          <p class="progress__metric">{{ masteredWords }}</p>
          <p class="progress__label">掌握单词</p>
        </div>
        <div class="progress__card">
          <p class="progress__metric">
            {{ (quizAccuracy * 100).toFixed(0) }}<span class="progress__unit">%</span>
          </p>
          <p class="progress__label">自测正确率</p>
        </div>
        <div class="progress__card">
          <p class="progress__metric">{{ reviewTotal }}</p>
          <p class="progress__label">复习词根</p>
        </div>
        <div class="progress__card">
          <p class="progress__metric">{{ reviewDueCount }}</p>
          <p class="progress__label">今日待复习</p>
        </div>
      </section>

      <!-- 学习曲线 -->
      <section class="progress__panel">
        <h2 class="progress__panel-title">学习曲线</h2>
        <VChart
          v-if="dailyProgress.length > 0"
          class="progress__chart"
          :option="dailyProgressOption"
          autoresize
        />
        <p v-else class="text-dim progress__empty">完成一次「今日学习」后，这里会展示你的学习曲线。</p>
      </section>

      <!-- 复习分布 -->
      <section class="progress__panel">
        <h2 class="progress__panel-title">复习遗忘曲线分布</h2>
        <VChart
          v-if="reviewTotal > 0"
          class="progress__chart"
          :option="reviewDistOption"
          autoresize
        />
        <p v-else class="text-dim progress__empty">开始复习后，这里会展示各遗忘曲线档位的词根分布。</p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.progress {
  padding-top: 40px;
  padding-bottom: 64px;
  max-width: 860px;
}

.progress__header {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 28px;
}

.progress__header h1 {
  color: var(--accent);
  font-size: clamp(1.8rem, 5vw, 2.5rem);
}

.progress__overview {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-bottom: 28px;
}

@media (max-width: 640px) {
  .progress__overview {
    grid-template-columns: repeat(2, 1fr);
  }
}

.progress__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 20px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
}

.progress__metric {
  font-family: var(--font-serif-title);
  font-size: 2rem;
  font-weight: 700;
  color: var(--accent);
  line-height: 1;
}

.progress__unit {
  font-size: 1rem;
  margin-left: 2px;
}

.progress__label {
  color: var(--text-dim);
  font-size: 0.85rem;
}

.progress__panel {
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
  margin-bottom: 20px;
}

.progress__panel-title {
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--text);
  margin-bottom: 8px;
}

.progress__chart {
  height: 280px;
  width: 100%;
}

.progress__empty {
  padding: 32px 0;
  text-align: center;
}

.progress__btn {
  min-height: 44px;
  padding: 10px 24px;
  border-radius: var(--radius);
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
}
</style>
