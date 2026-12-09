<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useDictionaryStore } from '@/stores/dictionary';
import { useSearch } from '@/composables/useSearch';
import type { Root, RootKind, WordHit } from '@/types/dictionary';
import SearchBar from '@/components/common/SearchBar.vue';
import LetterIndex from '@/components/common/LetterIndex.vue';
import RootCard from '@/components/root/RootCard.vue';
import WordCard from '@/components/word/WordCard.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import EmptyState from '@/components/common/EmptyState.vue';

const router = useRouter();
const dict = useDictionaryStore();
const { query, result } = useSearch(dict);

const activeLetter = ref('');

/** 当前词根分类筛选：'' = 全部，否则 root/prefix/suffix */
const activeKind = ref<'' | RootKind>('');

const letters = computed<string[]>(() => (dict.status === 'ready' ? dict.getLetters() : []));

const allRoots = computed<Root[]>(() =>
  dict.status === 'ready' ? dict.getAllRootsInOrder() : [],
);

/** 未搜索时的词根列表：字母 + 分类双重筛选，未选则展示全部 */
const browsableRoots = computed<Root[]>(() => {
  let roots = activeKind.value ? dict.getRootsByKind(activeKind.value) : allRoots.value;
  if (activeLetter.value) {
    roots = roots.filter((root) => {
      const letter = root.root.trim().toLowerCase().charAt(0);
      return letter === activeLetter.value;
    });
  }
  return roots;
});

const searching = computed(() => query.value.trim().length > 0);

// 搜索结果按类型拆为独立计算属性，避免模板中对联合类型做窄化
const exactRoot = computed<Root | undefined>(() =>
  result.value.type === 'root' ? result.value.root : undefined,
);
const exactWord = computed<WordHit | undefined>(() =>
  result.value.type === 'word' ? result.value.hit : undefined,
);
const listRoots = computed<Root[]>(() => (result.value.type === 'list' ? result.value.roots : []));
const listWords = computed<WordHit[]>(() =>
  result.value.type === 'list' ? result.value.words : [],
);

function selectLetter(letter: string): void {
  activeLetter.value = activeLetter.value === letter ? '' : letter;
}

function selectKind(kind: '' | RootKind): void {
  activeKind.value = activeKind.value === kind ? '' : kind;
}

function openRoot(root: Root): void {
  void router.push({ name: 'root-detail', params: { rootId: root.id } });
}

function openWord(hit: WordHit): void {
  void router.push({
    name: 'root-detail',
    params: { rootId: hit.root.id },
    query: { wordId: hit.word.id },
  });
}
</script>

<template>
  <div class="container dictionary">
    <h1 class="dictionary__title serif-title">词根词典</h1>

    <SearchBar v-model="query" placeholder="搜索词根、单词或中文释义" />

    <LoadingSpinner
      v-if="dict.status === 'idle' || dict.status === 'loading'"
      label="词典加载中…"
    />

    <EmptyState
      v-else-if="dict.status === 'error'"
      title="词典加载失败"
      :description="dict.error ?? '请检查网络后重试'"
    />

    <template v-else>
      <section v-if="searching" class="dictionary__results stack">
        <p v-if="result.type === 'empty'" class="text-dim text-small">搜索中…</p>

        <template v-else-if="exactRoot">
          <h2 class="dictionary__section-title">词根</h2>
          <RootCard :root="exactRoot" @open="openRoot" />
        </template>

        <template v-else-if="exactWord">
          <h2 class="dictionary__section-title">单词</h2>
          <WordCard :hit="exactWord" />
          <button type="button" class="dictionary__root-link" @click="openWord(exactWord)">
            查看所属词根 → {{ exactWord.root.root }}
          </button>
        </template>

        <template v-else-if="listRoots.length || listWords.length">
          <template v-if="listRoots.length">
            <h2 class="dictionary__section-title">词根</h2>
            <RootCard v-for="root in listRoots" :key="root.id" :root="root" @open="openRoot" />
          </template>
          <template v-if="listWords.length">
            <h2 class="dictionary__section-title">单词</h2>
            <WordCard v-for="hit in listWords" :key="hit.word.id" :hit="hit" />
          </template>
        </template>

        <EmptyState v-else title="未找到相关结果" description="换个词试试，或浏览下方字母索引。" />
      </section>

      <template v-else>
        <nav class="dictionary__kind-tabs" aria-label="词根分类筛选">
          <button
            type="button"
            class="dictionary__kind-tab"
            :class="{ 'dictionary__kind-tab--active': activeKind === '' }"
            @click="selectKind('')"
          >
            全部
          </button>
          <button
            type="button"
            class="dictionary__kind-tab"
            :class="{ 'dictionary__kind-tab--active': activeKind === 'root' }"
            @click="selectKind('root')"
          >
            词根
          </button>
          <button
            type="button"
            class="dictionary__kind-tab"
            :class="{ 'dictionary__kind-tab--active': activeKind === 'prefix' }"
            @click="selectKind('prefix')"
          >
            前缀
          </button>
          <button
            type="button"
            class="dictionary__kind-tab"
            :class="{ 'dictionary__kind-tab--active': activeKind === 'suffix' }"
            @click="selectKind('suffix')"
          >
            后缀
          </button>
        </nav>

        <LetterIndex :letters="letters" :active="activeLetter" @select="selectLetter" />

        <div v-if="browsableRoots.length" class="dictionary__list">
          <RootCard v-for="root in browsableRoots" :key="root.id" :root="root" @open="openRoot" />
        </div>
        <EmptyState v-else title="暂无词根" description="该字母下暂无词根。" />
      </template>
    </template>
  </div>
</template>

<style scoped>
.dictionary {
  padding-top: 40px;
  padding-bottom: 64px;
}

.dictionary__title {
  font-size: clamp(1.6rem, 4vw, 2.4rem);
  color: var(--accent);
  margin-bottom: 8px;
}

.dictionary__results {
  margin-top: 8px;
}

.dictionary__section-title {
  font-size: 0.9rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: var(--accent);
}

.dictionary__list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 8px;
}

.dictionary__kind-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}

.dictionary__kind-tab {
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 0.9rem;
  color: var(--text-dim);
  background: transparent;
  border: 1px solid var(--border);
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    border-color 0.15s ease;
}

.dictionary__kind-tab:hover {
  background: var(--bg-hover);
  color: var(--text);
}

.dictionary__kind-tab:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.dictionary__kind-tab--active {
  background: var(--accent);
  color: #0f2a24;
  border-color: var(--accent);
  font-weight: 700;
}

.dictionary__root-link {
  align-self: flex-start;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-size: 0.9rem;
  color: var(--accent);
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.dictionary__root-link:hover {
  background: var(--bg-hover);
  border-color: var(--accent);
}
</style>
