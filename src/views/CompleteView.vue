<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useDictionaryStore } from '@/stores/dictionary';
import { useDailyPlanStore } from '@/stores/dailyPlan';
import { pickEncouragement } from '@/services/encouragementService';
import { enrichmentService } from '@/services/enrichmentService';
import { syllableService } from '@/services/syllableService';
import { syllableAudio } from '@/services/syllableAudioService';
import { useToast } from '@/composables/useToast';
import type { Root, Word, WordEnrichment, SyllableEntry } from '@/types/dictionary';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import PronunciationButton from '@/components/common/PronunciationButton.vue';

/** 复习闪卡条目：单词 + 所属词根名 + 有道增强数据 */
interface CardItem {
  word: Word;
  rootName: string;
  enrichment?: WordEnrichment;
}

const router = useRouter();
const dict = useDictionaryStore();
const plan = useDailyPlanStore();
const toast = useToast();

const isLoading = computed(() => dict.status === 'idle' || dict.status === 'loading');

/** 今日累计已学词根（点「完成」时累计的记录） */
const todayRoots = computed<Root[]>(() => {
  if (dict.status !== 'ready') return [];
  return plan
    .getTodayLearnedRootIds()
    .map((id) => dict.getRootById(id))
    .filter((r): r is Root => r !== undefined);
});

/** 今日词根下的全部衍生单词，铺平为复习闪卡卡组（按单词抽卡） */
const reviewCards = computed<CardItem[]>(() =>
  todayRoots.value.flatMap((root) =>
    root.words.map((word) => ({
      word,
      rootName: root.root,
      enrichment: enrichmentService.getEnrichment(word.word),
    })),
  ),
);

/** 鼓励语：进入页面时随机抽取一句并固定（本次访问内不跳变） */
const encouragement = ref('');
onMounted(() => {
  encouragement.value = pickEncouragement();
  if (dict.status === 'idle') {
    void dict.load();
  }
  // 并行加载有道增强数据（失败静默，背面仍用 PDF 字段兜底）
  if (!enrichmentService.isReady()) {
    void enrichmentService.load().catch(() => undefined);
  }
  // 并行加载音节切分数据（失败静默，切词功能降级）
  if (!syllableService.isReady()) {
    void syllableService.load().catch(() => undefined);
  }
  if (!syllableService.isTimesReady()) {
    void syllableService.loadTimes();
  }
});

// —— 闪卡复习流程 ——
const reviewing = ref(false);
const reviewIndex = ref(0);
const flipped = ref(false);
const reviewDone = ref(false);
const showSyllables = ref(false);
const speakingSyllable = ref(-1);

const currentCard = computed<CardItem | null>(() => reviewCards.value[reviewIndex.value] ?? null);

const isFirst = computed(() => reviewIndex.value === 0);
const isLast = computed(() => reviewIndex.value === reviewCards.value.length - 1);

/** 当前卡片可展示的音节条目 */
const currentSyllableEntry = computed<SyllableEntry | undefined>(() =>
  currentCard.value ? syllableService.getEntry(currentCard.value.word.word) : undefined,
);
const currentSyllables = computed(() => currentSyllableEntry.value?.syllables ?? []);

/** 背面词缀拆解（PDF breakdown 优先，有道 etymEn 补充） */
const currentBreakdown = computed(() => {
  const card = currentCard.value;
  if (!card) return '';
  return card.word.breakdown || card.enrichment?.etymEn || '';
});

/** 背面词源故事（有道优先） */
const currentEtymZh = computed(() => currentCard.value?.enrichment?.etymZh ?? '');

/** 背面常用搭配（PDF + 有道合并） */
const currentPhrases = computed(() => {
  const card = currentCard.value;
  if (!card) return [] as { phrase: string; meaning: string }[];
  const result: { phrase: string; meaning: string }[] = [];
  for (const c of card.word.collocations ?? []) {
    result.push({ phrase: c, meaning: '' });
  }
  for (const p of card.enrichment?.phrases ?? []) {
    result.push({ phrase: p.phrase, meaning: p.meaning });
  }
  return result;
});

/** 背面例句（PDF 优先 + 有道补充） */
const currentExamples = computed(() => {
  const card = currentCard.value;
  if (!card) return [] as { en: string; zh: string }[];
  const result: { en: string; zh: string }[] = [];
  if (card.word.exampleSentence) {
    const [en, ...zhParts] = card.word.exampleSentence.split('\n').filter((s) => s.trim());
    result.push({ en: en ?? '', zh: zhParts.join(' ') });
  }
  for (const e of card.enrichment?.examples ?? []) {
    result.push({ en: e.en, zh: e.zh });
  }
  return result;
});

function startReview(): void {
  reviewing.value = true;
  reviewIndex.value = 0;
  flipped.value = false;
  showSyllables.value = false;
  reviewDone.value = false;
}

function flip(): void {
  flipped.value = !flipped.value;
}

function toggleSyllables(): void {
  showSyllables.value = !showSyllables.value;
}

function playSyllable(index: number): void {
  const card = currentCard.value;
  const entry = currentSyllableEntry.value;
  if (!card || !entry) return;
  if (!entry.phones || !entry.syllablePhones) {
    toast.show('该单词暂不支持音节发音', 'info');
    return;
  }
  speakingSyllable.value = index;
  void syllableAudio.playSyllable(
    entry,
    card.word.word,
    index,
    () => {
      speakingSyllable.value = -1;
    },
    () => {
      speakingSyllable.value = -1;
      toast.show('音节发音失败', 'error');
    },
  );
}

function goPrev(): void {
  if (reviewIndex.value > 0) {
    reviewIndex.value -= 1;
  }
}

function goNext(): void {
  if (reviewIndex.value < reviewCards.value.length - 1) {
    reviewIndex.value += 1;
  } else {
    // 最后一张翻完，视为本轮复习结束
    reviewDone.value = true;
    reviewing.value = false;
  }
}

// 切卡时复位翻转态与音节展示
watch(reviewIndex, () => {
  flipped.value = false;
  showSyllables.value = false;
  speakingSyllable.value = -1;
});

/** 触摸滑动切卡（左右滑切换上一张/下一张，与闪卡页一致） */
let touchStartX = 0;
let touchStartY = 0;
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
  if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) < Math.abs(dy)) return;
  if (dx < 0) {
    goNext();
  } else {
    goPrev();
  }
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
          今日已学 {{ todayRoots.length }} 个词根 · {{ reviewCards.length }} 个单词
        </p>
      </section>

      <!-- 闪卡复习流程 -->
      <section v-if="reviewing && currentCard" class="complete__deck">
        <div class="complete__progress text-dim">
          {{ reviewIndex + 1 }} / {{ reviewCards.length }}
        </div>

        <div class="complete__viewport">
          <button
            type="button"
            class="complete__arrow"
            :disabled="isFirst"
            aria-label="上一张"
            @click="goPrev"
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>

          <div
            class="complete__card"
            :class="{ 'complete__card--flipped': flipped }"
            role="button"
            tabindex="0"
            :aria-label="flipped ? '显示释义面，点击翻回单词面' : '显示单词面，点击翻到释义面'"
            @click="flip"
            @keydown.enter.prevent="flip"
            @keydown.space.prevent="flip"
            @touchstart.passive="onTouchStart"
            @touchend.passive="onTouchEnd"
          >
            <div class="complete__face complete__face--front">
              <div class="complete__word-row">
                <h2
                  class="complete__word serif-title complete__word--clickable"
                  :title="currentSyllables.length ? '点击查看音节切分' : ''"
                  @click.stop="toggleSyllables"
                >{{ currentCard.word.word }}</h2>
                <span class="complete__pron" @click.stop>
                  <PronunciationButton :text="currentCard.word.word" />
                </span>
              </div>
              <div v-if="showSyllables" class="complete__syllables">
                <template v-if="currentSyllables.length">
                  <button
                    v-for="(s, i) in currentSyllables"
                    :key="i"
                    type="button"
                    class="complete__syllable"
                    :class="{ 'complete__syllable--speaking': speakingSyllable === i }"
                    :aria-label="`朗读音节 ${s}`"
                    @click.stop="playSyllable(i)"
                  >
                    {{ s }}
                  </button>
                </template>
                <span v-else class="complete__syllable-empty text-dim">暂无音节数据</span>
              </div>
              <p v-if="currentCard.word.phonetic" class="complete__phonetic">{{ currentCard.word.phonetic }}</p>
              <p v-if="currentCard.word.pos" class="complete__pos">{{ currentCard.word.pos }}</p>
              <p class="complete__hint text-dim">点击翻面查看释义</p>
            </div>

            <div class="complete__face complete__face--back">
              <div class="complete__back-scroll">
                <h2
                  class="complete__word complete__word--back serif-title complete__word--clickable"
                  :title="currentSyllables.length ? '点击查看音节切分' : ''"
                  @click.stop="toggleSyllables"
                >
                  {{ currentCard.word.word }}
                </h2>
                <div v-if="showSyllables" class="complete__syllables complete__syllables--back">
                  <template v-if="currentSyllables.length">
                    <button
                      v-for="(s, i) in currentSyllables"
                      :key="i"
                      type="button"
                      class="complete__syllable"
                      :class="{ 'complete__syllable--speaking': speakingSyllable === i }"
                      :aria-label="`朗读音节 ${s}`"
                      @click.stop="playSyllable(i)"
                    >
                      {{ s }}
                    </button>
                  </template>
                  <span v-else class="complete__syllable-empty text-dim">暂无音节数据</span>
                </div>
                <p class="complete__meaning">{{ currentCard.word.meaning }}</p>

                <div class="complete__block">
                  <p class="complete__label">词根</p>
                  <p class="complete__value">{{ currentCard.rootName }}</p>
                </div>

                <div v-if="currentEtymZh" class="complete__block">
                  <p class="complete__label">词源</p>
                  <p class="complete__value">{{ currentEtymZh }}</p>
                </div>

                <div v-if="currentBreakdown" class="complete__block">
                  <p class="complete__label">词缀拆解</p>
                  <p class="complete__value">{{ currentBreakdown }}</p>
                </div>

                <div v-if="currentPhrases.length" class="complete__block">
                  <p class="complete__label">常用搭配</p>
                  <ul class="complete__list">
                    <li v-for="(p, i) in currentPhrases" :key="i" class="complete__list-item">
                      <span class="complete__phrase">{{ p.phrase }}</span>
                      <span v-if="p.meaning" class="complete__phrase-meaning">{{ p.meaning }}</span>
                    </li>
                  </ul>
                </div>

                <div v-if="currentExamples.length" class="complete__block">
                  <p class="complete__label">例句</p>
                  <div v-for="(e, i) in currentExamples" :key="i" class="complete__example">
                    <p class="complete__example-en">{{ e.en }}</p>
                    <p v-if="e.zh" class="complete__example-zh">{{ e.zh }}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            class="complete__arrow"
            :disabled="isLast"
            aria-label="下一张"
            @click="goNext"
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>

        <p class="complete__tip text-dim">点击卡片或按空格键翻面</p>
      </section>

      <!-- 复习完成提示 -->
      <section v-else-if="reviewDone" class="complete__review-done">
        <p class="complete__encouragement">今日单词复习完毕，记得牢的明天再见。</p>
      </section>

      <!-- 操作区 -->
      <section class="complete__actions">
        <button
          v-if="!reviewing && !reviewDone && reviewCards.length > 0"
          type="button"
          class="complete__primary"
          @click="startReview"
        >
          复习今日单词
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

/* —— 闪卡 —— */
.complete__deck {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
}

.complete__progress {
  text-align: center;
  font-size: 0.9rem;
}

.complete__viewport {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.complete__arrow {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  color: var(--accent);
  background: var(--bg-elev);
  border: 1px solid var(--border);
  box-shadow: var(--shadow);
  transition:
    background-color 0.2s ease,
    color 0.2s ease,
    opacity 0.2s ease;
}

.complete__arrow:hover:not(:disabled) {
  background: var(--accent);
  color: #0f2a24;
  border-color: var(--accent);
}

.complete__arrow:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.complete__arrow:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* 3D 翻转卡片 */
.complete__card {
  flex: 1;
  min-width: 0;
  height: 420px;
  position: relative;
  cursor: pointer;
  perspective: 1000px;
}

.complete__face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
  box-shadow: var(--shadow);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  transition: transform 0.5s ease;
}

.complete__face--front {
  transform: rotateY(0deg);
}

.complete__face--back {
  transform: rotateY(180deg);
  align-items: stretch;
  justify-content: flex-start;
  overflow: hidden;
}

.complete__back-scroll {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  height: 100%;
  overflow-y: auto;
  padding-right: 6px;
  /* 顺滑滚动 + 触屏惯性 */
  scroll-behavior: smooth;
  -webkit-overflow-scrolling: touch;
  /* 美化滚动条：细、圆角、跟随主题，默认半透明、hover 才醒目 */
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--accent) 35%, transparent) transparent;
}

.complete__back-scroll::-webkit-scrollbar {
  width: 6px;
}

.complete__back-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.complete__back-scroll::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--accent) 30%, transparent);
  border-radius: 999px;
  transition: background-color 0.2s ease;
}

.complete__back-scroll::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--accent) 55%, transparent);
}

.complete__word--back {
  font-size: 1.5rem;
  text-align: left;
}

.complete__block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.complete__label {
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--accent);
}

.complete__value {
  margin: 0;
  font-size: 0.92rem;
  color: var(--text);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.complete__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.complete__list-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.88rem;
}

.complete__phrase {
  color: var(--text);
  font-weight: 600;
}

.complete__phrase-meaning {
  color: var(--text-dim);
  font-size: 0.82rem;
}

.complete__example {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-left: 10px;
  border-left: 2px solid var(--border);
}

.complete__example-en {
  margin: 0;
  font-size: 0.9rem;
  color: var(--text);
  font-style: italic;
}

.complete__example-zh {
  margin: 0;
  font-size: 0.82rem;
  color: var(--text-dim);
}

.complete__card--flipped .complete__face--front {
  transform: rotateY(-180deg);
}

.complete__card--flipped .complete__face--back {
  transform: rotateY(0deg);
}

.complete__word-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.complete__pron {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.complete__word {
  font-size: 2rem;
  color: var(--text);
  overflow-wrap: anywhere;
  text-align: center;
}

.complete__word--clickable {
  cursor: pointer;
  transition: color 0.15s ease;
}

.complete__word--clickable:hover {
  color: var(--accent);
}

.complete__syllables {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 1.4rem;
}

.complete__syllables--back {
  justify-content: flex-start;
}

.complete__syllable {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 6px;
  border: none;
  border-radius: 6px;
  font-size: 1.3rem;
  font-weight: 600;
  color: var(--accent);
  letter-spacing: 0.02em;
  background: transparent;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    color 0.15s ease;
}

.complete__syllable:hover {
  background: color-mix(in srgb, var(--accent) 15%, transparent);
}

.complete__syllable:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.complete__syllable--speaking {
  color: var(--text);
  background: color-mix(in srgb, var(--accent) 30%, transparent);
}

.complete__syllable-empty {
  font-size: 0.85rem;
}

.complete__phonetic {
  font-size: 1rem;
  color: var(--text-dim);
}

.complete__pos {
  padding: 2px 10px;
  border-radius: 6px;
  font-size: 0.8rem;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, transparent);
}

.complete__hint {
  position: absolute;
  bottom: 18px;
  font-size: 0.8rem;
}

.complete__meaning {
  font-size: 1rem;
  color: var(--text);
  text-align: center;
  overflow-wrap: anywhere;
}

.complete__tip {
  text-align: center;
  font-size: 0.8rem;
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

@media (max-width: 767px) {
  /* 移动端卡片左右各留 15px（覆盖全局 container 的 16px padding） */
  .complete {
    padding-inline: 15px;
  }

  .complete__card {
    height: 480px;
  }

  /* 移动端隐藏左右箭头，卡片占满视口 */
  .complete__arrow {
    display: none;
  }

  .complete__viewport {
    gap: 0;
  }
}
</style>
