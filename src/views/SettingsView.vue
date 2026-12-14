<script setup lang="ts">
import { useSettingsStore } from '@/stores/settings';
import { useDataReset } from '@/composables/useDataReset';
import ThemeToggle from '@/components/common/ThemeToggle.vue';

const settings = useSettingsStore();
const { clearAll, clearProgress } = useDataReset();

function onDailyCountChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const value = Number.parseInt(input.value, 10);
  if (Number.isFinite(value) && value >= 1) {
    settings.setDailyCount(value);
  } else {
    // 非法输入回退显示当前有效值
    input.value = String(settings.dailyCount);
  }
}

function onAutoPronounceChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  settings.setAutoPronounce(input.checked);
}

async function clearAllData(): Promise<void> {
  const confirmed = window.confirm('确定要清空所有本地学习数据吗？此操作不可恢复。');
  if (!confirmed) {
    return;
  }
  await clearAll();
  window.location.reload();
}

async function clearProgressData(): Promise<void> {
  const confirmed = window.confirm('确定要清空学习进度吗？已学词根、复习记录与自测成绩将被重置（生词本与设置保留）。此操作不可恢复。');
  if (!confirmed) {
    return;
  }
  await clearProgress();
  window.location.reload();
}
</script>

<template>
  <div class="container settings">
    <h1 class="settings__title serif-title">设置</h1>

    <section class="settings__group">
      <h2 class="settings__label">每日带背数量</h2>
      <p class="settings__hint text-dim">每次「今日带背」学习的词根数量</p>
      <input
        class="settings__number"
        type="number"
        min="1"
        max="20"
        :value="settings.dailyCount"
        @change="onDailyCountChange"
      />
    </section>

    <section class="settings__group">
      <h2 class="settings__label">主题</h2>
      <p class="settings__hint text-dim">深色护眼为默认</p>
      <ThemeToggle />
    </section>

    <section class="settings__group">
      <div class="settings__row">
        <div>
          <h2 class="settings__label">自动发音</h2>
          <p class="settings__hint text-dim">浏览单词时自动朗读</p>
        </div>
        <input
          class="settings__switch"
          type="checkbox"
          role="switch"
          :checked="settings.autoPronounce"
          @change="onAutoPronounceChange"
        />
      </div>
    </section>

    <section class="settings__group settings__group--danger">
      <h2 class="settings__label">数据</h2>
      <p class="settings__hint text-dim">清空学习进度（保留生词本与设置，仅本地）</p>
      <button type="button" class="settings__danger-btn settings__danger-btn--spaced" @click="clearProgressData">清空学习进度</button>
      <p class="settings__hint text-dim settings__hint--spaced">清空收藏、学习进度与设置（仅本地）</p>
      <button type="button" class="settings__danger-btn" @click="clearAllData">清空本地数据</button>
    </section>
  </div>
</template>

<style scoped>
.settings {
  padding-top: 40px;
  padding-bottom: 64px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.settings__title {
  font-size: clamp(1.6rem, 4vw, 2.4rem);
  color: var(--accent);
}

.settings__group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
}

.settings__label {
  font-size: 1rem;
  color: var(--text);
}

.settings__hint {
  font-size: 0.85rem;
}

.settings__number {
  max-width: 120px;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg);
  color: var(--text);
}

.settings__number:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.settings__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.settings__switch {
  width: 22px;
  height: 22px;
  accent-color: var(--accent);
  cursor: pointer;
}

.settings__group--danger {
  border-color: color-mix(in srgb, var(--danger) 45%, var(--border));
}

.settings__danger-btn {
  align-self: flex-start;
  min-height: 44px;
  padding: 10px 22px;
  border: 1px solid var(--danger);
  border-radius: var(--radius);
  font-weight: 700;
  color: var(--danger);
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.settings__danger-btn:hover {
  background: var(--danger);
  color: #ffffff;
}

.settings__danger-btn--spaced {
  margin-bottom: 4px;
}

.settings__hint--spaced {
  margin-top: 16px;
}
</style>
