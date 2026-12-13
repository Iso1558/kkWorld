<script setup lang="ts">
import type { WordHit } from '@/types/dictionary';
import PronunciationButton from '@/components/common/PronunciationButton.vue';
import FavoriteButton from '@/components/common/FavoriteButton.vue';

defineProps<{
  /** 单词反查/搜索命中（含 word 与所属 root） */
  hit: WordHit;
}>();
</script>

<template>
  <article class="word-card">
    <div class="word-card__header">
      <div class="word-card__title">
        <div class="word-card__title-row">
          <h3 class="word-card__word serif-title">{{ hit.word.word }}</h3>
          <span v-if="hit.word.phonetic" class="word-card__phonetic">{{ hit.word.phonetic }}</span>
          <span v-if="hit.word.pos" class="word-card__pos">{{ hit.word.pos }}</span>
        </div>
      </div>
      <div class="word-card__actions">
        <PronunciationButton :text="hit.word.word" />
        <FavoriteButton :word-id="hit.word.id" :root-id="hit.root.id" />
      </div>
    </div>

    <p v-if="hit.word.meaning" class="word-card__meaning">{{ hit.word.meaning }}</p>

    <dl class="word-card__fields">
      <div v-if="hit.word.breakdown" class="field">
        <dt class="field__label">词根词缀拆解</dt>
        <dd class="field__value">{{ hit.word.breakdown }}</dd>
      </div>

      <div v-if="hit.word.mnemonic" class="field">
        <dt class="field__label">助记</dt>
        <dd class="field__value">{{ hit.word.mnemonic }}</dd>
      </div>

      <div v-if="hit.word.collocations.length" class="field">
        <dt class="field__label">固定搭配</dt>
        <dd class="field__value field__value--tags">
          <span v-for="collocation in hit.word.collocations" :key="collocation" class="word-card__tag">
            {{ collocation }}
          </span>
        </dd>
      </div>

      <div v-if="hit.word.exampleSentence" class="field">
        <dt class="field__label">真题原句</dt>
        <dd class="field__value field__value--quote">{{ hit.word.exampleSentence }}</dd>      </div>

      <div v-if="hit.word.exampleSource" class="field">
        <dt class="field__label">出处</dt>
        <dd class="field__value">{{ hit.word.exampleSource }}</dd>
      </div>

      <div v-if="hit.word.notes" class="field">
        <dt class="field__label">补充注意</dt>
        <dd class="field__value">{{ hit.word.notes }}</dd>
      </div>
    </dl>
  </article>
</template>

<style scoped>
.word-card {
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.word-card__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.word-card__title {
  min-width: 0;
}

.word-card__title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
}

.word-card__word {
  font-size: 1.4rem;
  color: var(--text);
  overflow-wrap: anywhere;
}

.word-card__phonetic {
  font-size: 0.9rem;
  color: var(--text-dim);
}

.word-card__pos {
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 0.75rem;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, transparent);
}

.word-card__actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.word-card__meaning {
  font-size: 1rem;
  color: var(--text);
}

.word-card__fields {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.field__label {
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--accent);
}

.field__value {
  margin: 0;
  font-size: 0.92rem;
  color: var(--text-dim);
  overflow-wrap: anywhere;
}

.field__value--tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.field__value--quote {
  font-style: italic;
  padding-left: 10px;
  border-left: 2px solid var(--border);
  color: var(--text);
  white-space: pre-line;
}

.word-card__tag {
  padding: 2px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 0.8rem;
  color: var(--text-dim);
  background: var(--bg);
}
</style>
