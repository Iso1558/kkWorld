<script setup lang="ts">
import { ref, watch } from 'vue';
import type { Root } from '@/types/dictionary';
import EmptyState from '@/components/common/EmptyState.vue';
import RootDetail from '@/components/root/RootDetail.vue';
import WordCard from '@/components/word/WordCard.vue';

const props = defineProps<{
  /** 今日待背词根 */
  roots: Root[];
}>();

const emit = defineEmits<{
  (e: 'complete'): void;
}>();

/** 当前展示的词根下标（按词根分页，一页一个词根及其衍生单词） */
const currentIndex = ref(0);

/** 触摸滑动起点坐标（用于左右滑动切词根，与闪卡手势一致） */
let touchStartX = 0;
let touchStartY = 0;
/** 判定为滑动的阈值（px） */
const SWIPE_THRESHOLD = 50;

function onTouchStart(e: TouchEvent): void {
  if (e.touches.length !== 1) return;
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}

function onTouchEnd(e: TouchEvent): void {
  if (e.changedTouches.length !== 1) return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  // 水平位移需明显大于垂直，且超过阈值，才视为切词根（避免误触上下滚动）
  if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) < Math.abs(dy)) return;
  if (dx < 0) {
    goNext();
  } else {
    goPrev();
  }
}

// 词根列表变化（完成一批进入下一批、或跨天切批）时，复位到第一页。
// 关键：不能只在越界时复位——完成今日学习后 roots 换成全新的一批，若长度恰好
// 相同（如 dailyCount 固定），currentIndex 会停在旧「最后一页」下标，导致
// 「完成今日学习」按钮在新一批首屏就错误显示。故只要列表引用变化就回到第 0 页。
watch(
  () => props.roots,
  () => {
    currentIndex.value = 0;
  },
);

/** 是否最后一页（此时展示「完成今日学习」按钮） */
const isLast = () => currentIndex.value === props.roots.length - 1;

function goPrev(): void {
  if (currentIndex.value > 0) {
    currentIndex.value -= 1;
  }
}

function goNext(): void {
  if (currentIndex.value < props.roots.length - 1) {
    currentIndex.value += 1;
  }
}

function goTo(index: number): void {
  if (index >= 0 && index < props.roots.length) {
    currentIndex.value = index;
  }
}

function handleComplete(): void {
  emit('complete');
}
</script>

<template>
  <section class="daily-plan">
    <EmptyState
      v-if="roots.length === 0"
      title="今日暂无待背词根"
      description="全部词根已学习完成，或词典尚未加载。"
    />

    <template v-else>
      <div
        class="daily-plan__viewport"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
      >
        <button
          type="button"
          class="daily-plan__arrow daily-plan__arrow--prev"
          :disabled="currentIndex === 0"
          aria-label="上一个词根"
          @click="goPrev"
        >
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <div class="daily-plan__root">
          <RootDetail :root="roots[currentIndex]" />
          <div class="daily-plan__words">
            <WordCard
              v-for="word in roots[currentIndex].words"
              :key="word.id"
              :hit="{ word, root: roots[currentIndex] }"
            />
          </div>
        </div>

        <button
          type="button"
          class="daily-plan__arrow daily-plan__arrow--next"
          :disabled="isLast()"
          aria-label="下一个词根"
          @click="goNext"
        >
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      <!-- 圆点指示器 -->
      <div class="daily-plan__dots">
        <button
          v-for="(root, index) in roots"
          :key="root.id"
          type="button"
          class="daily-plan__dot"
          :class="{ 'daily-plan__dot--active': index === currentIndex }"
          :aria-label="`第 ${index + 1} 个词根：${root.root}`"
          :aria-current="index === currentIndex ? 'page' : undefined"
          @click="goTo(index)"
        />
      </div>

      <button
        v-if="isLast()"
        type="button"
        class="daily-plan__complete"
        @click="handleComplete"
      >
        完成今日学习
      </button>
    </template>
  </section>
</template>

<style scoped>
.daily-plan {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.daily-plan__viewport {
  display: flex;
  align-items: center;
}

/* 内容两侧预留箭头空间，避免被固定定位的箭头遮挡 */
.daily-plan__root {
  flex: 1;
  min-width: 0;
  padding: 0 76px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.daily-plan__words {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 箭头：固定在视口两侧、始终屏幕垂直居中 */
.daily-plan__arrow {
  position: fixed;
  top: 50%;
  z-index: 20;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  color: var(--accent);
  background: var(--bg-elev);
  border: 1px solid var(--border);
  box-shadow: var(--shadow);
  transform: translateY(-50%);
  transition:
    background-color 0.2s ease,
    color 0.2s ease,
    border-color 0.2s ease,
    opacity 0.2s ease;
}

.daily-plan__arrow--prev {
  left: 16px;
}

.daily-plan__arrow--next {
  right: 16px;
}

.daily-plan__arrow:hover:not(:disabled) {
  background: var(--accent);
  color: #0f2a24;
  border-color: var(--accent);
}

.daily-plan__arrow:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.daily-plan__arrow:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.daily-plan__dots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.daily-plan__dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--border);
  transition:
    background-color 0.2s ease,
    transform 0.15s ease;
}

.daily-plan__dot--active {
  background: var(--accent);
  transform: scale(1.3);
}

.daily-plan__dot:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* 窄屏：隐藏左右箭头，词根内容区不再为箭头让位（卡片靠容器留白放大） */
@media (max-width: 767px) {
  .daily-plan__root {
    padding: 0;
  }

  .daily-plan__arrow {
    display: none;
  }
}

.daily-plan__complete {
  align-self: center;
  min-width: 200px;
  min-height: 48px;
  padding: 12px 24px;
  border-radius: var(--radius);
  font-size: 1rem;
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
  transition:
    filter 0.2s ease,
    transform 0.15s ease;
}

.daily-plan__complete:hover {
  filter: brightness(1.06);
}

.daily-plan__complete:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.daily-plan__complete:active {
  transform: translateY(1px);
}
</style>
