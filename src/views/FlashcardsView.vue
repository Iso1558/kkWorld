<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useDictionaryStore } from '@/stores/dictionary';
import type { Word, WordEnrichment, SyllableEntry } from '@/types/dictionary';
import { enrichmentService } from '@/services/enrichmentService';
import { syllableService } from '@/services/syllableService';
import { syllableAudio } from '@/services/syllableAudioService';
import { useToast } from '@/composables/useToast';
import PronunciationButton from '@/components/common/PronunciationButton.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import EmptyState from '@/components/common/EmptyState.vue';

/** 闪卡条目：单词 + 所属词根名 + 有道增强数据 */
interface CardItem {
  word: Word;
  rootName: string;
  enrichment?: WordEnrichment;
}

/** 默认一轮闪卡数量 */
const DEFAULT_DECK_SIZE = 20;

const dict = useDictionaryStore();

const isLoading = computed(() => dict.status === 'idle' || dict.status === 'loading');

/** 有道增强数据是否已就绪（用于在抽卡前确保背面数据齐全） */
const enrichReady = ref(false);

/** 音节切分数据是否已就绪（切词展示依赖） */
const syllableReady = ref(false);

/** 当前卡片是否显示音节切词（点击单词切换，正反面共用） */
const showSyllables = ref(false);

/** 正在播放的音节序号（用于高亮，-1 表示无） */
const speakingSyllable = ref(-1);

const toast = useToast();

/** 触摸滑动起点坐标（用于左右滑动切卡） */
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
  // 水平位移需明显大于垂直，且超过阈值，才视为切卡（避免误触上下滚动）
  if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) < Math.abs(dy)) return;
  if (dx < 0) {
    goNext();
  } else {
    goPrev();
  }
}

/** 当前卡片可展示的音节条目（含音素字段，供切片发音） */
const currentSyllableEntry = computed<SyllableEntry | undefined>(() =>
  currentCard.value ? syllableService.getEntry(currentCard.value.word.word) : undefined,
);

/** 当前卡片可展示的音节列表 */
const currentSyllables = computed(() => currentSyllableEntry.value?.syllables ?? []);

/** 全库单词 + 词根名 + 增强数据候选池 */
const allCards = computed<CardItem[]>(() =>
  dict.status === 'ready'
    ? dict.getAllRootsInOrder().flatMap((root) =>
        root.words.map((word) => ({
          word,
          rootName: root.root,
          enrichment: enrichmentService.getEnrichment(word.word),
        })),
      )
    : [],
);

/** 本轮闪卡（随机抽 N 个） */
const deck = ref<CardItem[]>([]);
const currentIndex = ref(0);
/** 当前卡片是否已翻转（true=显示释义面） */
const flipped = ref(false);
const initialized = ref(false);

const currentCard = computed<CardItem | null>(() => deck.value[currentIndex.value] ?? null);

const isFirst = computed(() => currentIndex.value === 0);
const isLast = computed(() => currentIndex.value === deck.value.length - 1);

/** 当前卡片背面可展示的词源（有道词源优先，PDF 无此字段） */
const currentEtymZh = computed(() => currentCard.value?.enrichment?.etymZh ?? '');

/** 当前卡片背面可展示的词缀拆解（PDF breakdown 优先，有道 etymEn 补充） */
const currentBreakdown = computed(() => {
  const card = currentCard.value;
  if (!card) return '';
  return card.word.breakdown || card.enrichment?.etymEn || '';
});

/** 当前卡片背面可展示的常用搭配（PDF collocations + 有道 phrases 合并去重） */
const currentPhrases = computed(() => {
  const card = currentCard.value;
  if (!card) return [] as { phrase: string; meaning: string }[];
  const result: { phrase: string; meaning: string }[] = [];
  // PDF 已有搭配（纯短语，无单独释义）
  for (const c of card.word.collocations ?? []) {
    result.push({ phrase: c, meaning: '' });
  }
  // 有道搭配（phrase + meaning）
  for (const p of card.enrichment?.phrases ?? []) {
    result.push({ phrase: p.phrase, meaning: p.meaning });
  }
  return result;
});

/** 当前卡片背面可展示的例句（PDF 例句优先，有道双语例句补充） */
const currentExamples = computed(() => {
  const card = currentCard.value;
  if (!card) return [] as { en: string; zh: string }[];
  const result: { en: string; zh: string }[] = [];
  if (card.word.exampleSentence) {
    // 讲义例句形如「英文原句\n中文翻译」，拆成 en/zh 两段（与有道例句结构对齐）
    const [en, ...zhParts] = card.word.exampleSentence.split('\n').filter((s) => s.trim());
    result.push({ en: en ?? '', zh: zhParts.join(' ') });
  }
  for (const e of card.enrichment?.examples ?? []) {
    result.push({ en: e.en, zh: e.zh });
  }
  return result;
});

/** 随机抽 N 个单词作闪卡 */
function pickDeck(): CardItem[] {
  const pool = [...allCards.value];
  const size = Math.min(DEFAULT_DECK_SIZE, pool.length);
  for (let i = 0; i < size; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, size);
}

function startDeck(): void {
  deck.value = pickDeck();
  currentIndex.value = 0;
  flipped.value = false;
  showSyllables.value = false;
  initialized.value = true;
}

function flip(): void {
  flipped.value = !flipped.value;
}

/** 点击单词：切换音节切词展示（正反面均可用） */
function toggleSyllables(): void {
  showSyllables.value = !showSyllables.value;
}

/** 点击某个音节：切片播放该音节发音 */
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
  if (currentIndex.value > 0) {
    currentIndex.value -= 1;
    flipped.value = false;
  }
}

function goNext(): void {
  if (currentIndex.value < deck.value.length - 1) {
    currentIndex.value += 1;
    flipped.value = false;
  }
}

// 切卡片时复位翻转态与音节展示（防漏：翻页后重置正面）
watch(currentIndex, () => {
  flipped.value = false;
  showSyllables.value = false;
  speakingSyllable.value = -1;
});

onMounted(() => {
  if (dict.status === 'idle') {
    void dict.load();
  }
  // 并行加载有道增强数据；就绪后置标记（失败静默，背面仍用 PDF 字段兜底）
  if (!enrichmentService.isReady()) {
    void enrichmentService
      .load()
      .then(() => {
        enrichReady.value = true;
      })
      .catch(() => {
        enrichReady.value = true; // 失败也置 true，避免卡在未就绪态
      });
  } else {
    enrichReady.value = true;
  }
  // 并行加载音节切分数据（失败静默，切词功能降级为不展示）
  if (!syllableService.isReady()) {
    void syllableService
      .load()
      .then(() => {
        syllableReady.value = true;
      })
      .catch(() => {
        syllableReady.value = true; // 失败也置 true，避免卡在未就绪态
      });
  } else {
    syllableReady.value = true;
  }
  // 加载音节发音时间戳（静音定界 + 权重内插，切片发音优先用精确时间戳）
  if (!syllableService.isTimesReady()) {
    void syllableService.loadTimes();
  }
});
</script>

<template>
  <div class="container flashcards">
    <header class="flashcards__header">
      <h1 class="serif-title">闪卡记忆</h1>
      <p class="text-dim">点卡片翻面，正面背单词、反面看释义</p>
    </header>

    <LoadingSpinner v-if="isLoading" label="词典加载中…" />

    <EmptyState
      v-else-if="dict.status === 'error'"
      title="词典加载失败"
      :description="dict.error ?? '请检查网络后重试'"
    >
      <button type="button" class="flashcards__primary" @click="() => void dict.load()">
        重新加载
      </button>
    </EmptyState>

    <!-- 未开始 -->
    <section v-else-if="!initialized" class="flashcards__start">
      <p class="flashcards__start-desc">每轮 {{ DEFAULT_DECK_SIZE }} 张卡片，先回忆再翻面核对。</p>
      <button
        type="button"
        class="flashcards__primary"
        :disabled="!enrichReady"
        @click="startDeck"
      >
        {{ enrichReady ? '开始学习' : '数据加载中…' }}
      </button>
    </section>

    <!-- 学习完毕 -->
    <EmptyState
      v-else-if="currentCard === null"
      title="本轮闪卡已学完"
      description="翻完一遍了，再来一轮巩固吧。"
    >
      <button type="button" class="flashcards__primary" @click="startDeck">再来一轮</button>
    </EmptyState>

    <!-- 学习中 -->
    <section v-else class="flashcards__deck">
      <div class="flashcards__progress text-dim">
        {{ currentIndex + 1 }} / {{ deck.length }}
      </div>

      <div class="flashcards__viewport">
        <button
          type="button"
          class="flashcards__arrow"
          :disabled="isFirst"
          aria-label="上一张"
          @click="goPrev"
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <div
          class="flashcards__card"
          :class="{ 'flashcards__card--flipped': flipped }"
          role="button"
          tabindex="0"
          :aria-label="flipped ? '显示释义面，点击翻回单词面' : '显示单词面，点击翻到释义面'"
          @click="flip"
          @keydown.enter.prevent="flip"
          @keydown.space.prevent="flip"
          @touchstart.passive="onTouchStart"
          @touchend.passive="onTouchEnd"
        >
          <div class="flashcards__face flashcards__face--front">
            <div class="flashcards__word-row">
              <h2
                class="flashcards__word serif-title flashcards__word--clickable"
                :title="currentSyllables.length ? '点击查看音节切分' : ''"
                @click.stop="toggleSyllables"
              >{{ currentCard.word.word }}</h2>
              <span class="flashcards__pron" @click.stop>
                <PronunciationButton :text="currentCard.word.word" />
              </span>
            </div>
            <!-- 音节切词展示（点击单词切换，点击音节发音） -->
            <div v-if="showSyllables" class="flashcards__syllables">
              <template v-if="currentSyllables.length">
                <button
                  v-for="(s, i) in currentSyllables"
                  :key="i"
                  type="button"
                  class="flashcards__syllable"
                  :class="{ 'flashcards__syllable--speaking': speakingSyllable === i }"
                  :aria-label="`朗读音节 ${s}`"
                  @click.stop="playSyllable(i)"
                >
                  {{ s }}
                </button>
              </template>
              <span v-else class="flashcards__syllable-empty text-dim">暂无音节数据</span>
            </div>
            <p v-if="currentCard.word.phonetic" class="flashcards__phonetic">{{ currentCard.word.phonetic }}</p>
            <p v-if="currentCard.word.pos" class="flashcards__pos">{{ currentCard.word.pos }}</p>
            <p class="flashcards__hint text-dim">点击翻面查看释义</p>
          </div>

          <div class="flashcards__face flashcards__face--back">
            <div class="flashcards__back-scroll">
              <h2
                class="flashcards__word flashcards__word--back serif-title flashcards__word--clickable"
                :title="currentSyllables.length ? '点击查看音节切分' : ''"
                @click.stop="toggleSyllables"
              >
                {{ currentCard.word.word }}
              </h2>
              <!-- 音节切词展示（背面同样支持点击发音） -->
              <div v-if="showSyllables" class="flashcards__syllables flashcards__syllables--back">
                <template v-if="currentSyllables.length">
                  <button
                    v-for="(s, i) in currentSyllables"
                    :key="i"
                    type="button"
                    class="flashcards__syllable"
                    :class="{ 'flashcards__syllable--speaking': speakingSyllable === i }"
                    :aria-label="`朗读音节 ${s}`"
                    @click.stop="playSyllable(i)"
                  >
                    {{ s }}
                  </button>
                </template>
                <span v-else class="flashcards__syllable-empty text-dim">暂无音节数据</span>
              </div>
              <p class="flashcards__meaning">{{ currentCard.word.meaning }}</p>

              <!-- 词根意思 -->
              <div class="flashcards__block">
                <p class="flashcards__label">词根</p>
                <p class="flashcards__value">{{ currentCard.rootName }} — {{ currentCard.word.meaning }}</p>
              </div>

              <!-- 词源（词根意思/故事，来自有道） -->
              <div v-if="currentEtymZh" class="flashcards__block">
                <p class="flashcards__label">词源</p>
                <p class="flashcards__value">{{ currentEtymZh }}</p>
              </div>

              <!-- 词缀拆解 -->
              <div v-if="currentBreakdown" class="flashcards__block">
                <p class="flashcards__label">词缀拆解</p>
                <p class="flashcards__value">{{ currentBreakdown }}</p>
              </div>

              <!-- 常用搭配 -->
              <div v-if="currentPhrases.length" class="flashcards__block">
                <p class="flashcards__label">常用搭配</p>
                <ul class="flashcards__list">
                  <li v-for="(p, i) in currentPhrases" :key="i" class="flashcards__list-item">
                    <span class="flashcards__phrase">{{ p.phrase }}</span>
                    <span v-if="p.meaning" class="flashcards__phrase-meaning">{{ p.meaning }}</span>
                  </li>
                </ul>
              </div>

              <!-- 例句 -->
              <div v-if="currentExamples.length" class="flashcards__block">
                <p class="flashcards__label">例句</p>
                <div v-for="(e, i) in currentExamples" :key="i" class="flashcards__example">
                  <p class="flashcards__example-en">{{ e.en }}</p>
                  <p v-if="e.zh" class="flashcards__example-zh">{{ e.zh }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="flashcards__arrow"
          :disabled="isLast"
          aria-label="下一张"
          @click="goNext"
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      <p class="flashcards__tip text-dim">点击卡片或按空格键翻面</p>
    </section>
  </div>
</template>

<style scoped>
.flashcards {
  padding-top: 40px;
  padding-bottom: 64px;
  max-width: 640px;
}

.flashcards__header {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 28px;
}

.flashcards__header h1 {
  color: var(--accent);
  font-size: clamp(1.8rem, 5vw, 2.5rem);
}

.flashcards__start {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  padding: 40px 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
  text-align: center;
}

.flashcards__start-desc {
  color: var(--text-dim);
}

.flashcards__primary {
  min-height: 44px;
  padding: 10px 24px;
  border-radius: var(--radius);
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
  transition: filter 0.2s ease;
}

.flashcards__primary:hover {
  filter: brightness(1.06);
}

.flashcards__deck {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.flashcards__progress {
  text-align: center;
  font-size: 0.9rem;
}

.flashcards__viewport {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.flashcards__arrow {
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

.flashcards__arrow:hover:not(:disabled) {
  background: var(--accent);
  color: #0f2a24;
  border-color: var(--accent);
}

.flashcards__arrow:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.flashcards__arrow:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* 3D 翻转卡片 */
.flashcards__card {
  flex: 1;
  min-width: 0;
  height: 420px;
  position: relative;
  cursor: pointer;
  perspective: 1000px;
}

.flashcards__face {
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

.flashcards__face--front {
  transform: rotateY(0deg);
}

.flashcards__face--back {
  transform: rotateY(180deg);
  align-items: stretch;
  justify-content: flex-start;
  overflow: hidden;
}

/* 背面滚动区（内容多时内部滚动，不撑破卡片） */
.flashcards__back-scroll {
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

.flashcards__back-scroll::-webkit-scrollbar {
  width: 6px;
}

.flashcards__back-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.flashcards__back-scroll::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--accent) 30%, transparent);
  border-radius: 999px;
  transition: background-color 0.2s ease;
}

.flashcards__back-scroll::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--accent) 55%, transparent);
}

.flashcards__word--back {
  font-size: 1.5rem;
  text-align: left;
}

.flashcards__block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.flashcards__label {
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--accent);
}

.flashcards__value {
  margin: 0;
  font-size: 0.92rem;
  color: var(--text);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.flashcards__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.flashcards__list-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.88rem;
}

.flashcards__phrase {
  color: var(--text);
  font-weight: 600;
}

.flashcards__phrase-meaning {
  color: var(--text-dim);
  font-size: 0.82rem;
}

.flashcards__example {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-left: 10px;
  border-left: 2px solid var(--border);
}

.flashcards__example-en {
  margin: 0;
  font-size: 0.9rem;
  color: var(--text);
  font-style: italic;
}

.flashcards__example-zh {
  margin: 0;
  font-size: 0.82rem;
  color: var(--text-dim);
}

.flashcards__card--flipped .flashcards__face--front {
  transform: rotateY(-180deg);
}

.flashcards__card--flipped .flashcards__face--back {
  transform: rotateY(0deg);
}

.flashcards__word-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.flashcards__pron {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.flashcards__word {
  font-size: 2rem;
  color: var(--text);
  overflow-wrap: anywhere;
  text-align: center;
}

.flashcards__word--clickable {
  cursor: pointer;
  transition: color 0.15s ease;
}

.flashcards__word--clickable:hover {
  color: var(--accent);
}

/* 音节切词展示 */
.flashcards__syllables {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 1.4rem;
}

/* 背面音节靠左对齐，与标题一致 */
.flashcards__syllables--back {
  justify-content: flex-start;
}

.flashcards__syllable {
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

.flashcards__syllable:hover {
  background: color-mix(in srgb, var(--accent) 15%, transparent);
}

.flashcards__syllable:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.flashcards__syllable--speaking {
  color: var(--text);
  background: color-mix(in srgb, var(--accent) 30%, transparent);
}

.flashcards__syllable-empty {
  font-size: 0.85rem;
}

.flashcards__phonetic {
  font-size: 1rem;
  color: var(--text-dim);
}

.flashcards__pos {
  padding: 2px 10px;
  border-radius: 6px;
  font-size: 0.8rem;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, transparent);
}

.flashcards__hint {
  position: absolute;
  bottom: 18px;
  font-size: 0.8rem;
}

.flashcards__meaning {
  font-size: 1rem;
  color: var(--text);
  text-align: center;
  overflow-wrap: anywhere;
}

.flashcards__tip {
  text-align: center;
  font-size: 0.8rem;
}

@media (max-width: 767px) {
  /* 移动端卡片左右各留 15px（覆盖全局 container 的 16px padding） */
  .flashcards {
    padding-inline: 15px;
  }

  .flashcards__card {
    height: 480px;
  }

  /* 移动端隐藏左右箭头，卡片占满视口 */
  .flashcards__arrow {
    display: none;
  }

  .flashcards__viewport {
    gap: 0;
  }
}
</style>
