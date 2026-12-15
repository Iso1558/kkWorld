/**
 * 音节切分与切片发音（composables 层）。
 *
 * 连接 syllableService / syllableAudioService 与组件：确保数据加载、查询音节、
 * 校验切片发音能力、委托切片播放。组件不直接依赖 service，保持分层不可逆。
 */
import { ref } from 'vue';
import { syllableService, type SyllableService } from '@/services/syllableService';
import { syllableAudio } from '@/services/syllableAudioService';
import type { SyllableEntry } from '@/types/dictionary';

/** 切片发音依赖的最小接口（syllableAudio 单例满足，便于测试注入 fake） */
export interface SyllablePlayer {
  playSyllable(
    entry: SyllableEntry,
    word: string,
    index: number,
    onEnd?: () => void,
    onError?: (err: unknown) => void,
  ): Promise<boolean>;
}

export function useSyllables(
  service: SyllableService = syllableService,
  player: SyllablePlayer = syllableAudio,
) {
  /** 音节切分数据是否已就绪 */
  const ready = ref(service.isReady());
  /** 音节发音时间戳是否已就绪（失败不阻断切词展示） */
  const timesReady = ref(service.isTimesReady());

  /**
   * 确保音节数据与时间戳数据加载完成（幂等）。
   * 音节数据加载失败静默，切词功能降级为不展示；时间戳失败由 service 内部降级。
   */
  async function ensureLoaded(): Promise<void> {
    if (!ready.value) {
      try {
        await service.load();
      } catch {
        // 静默降级
      } finally {
        ready.value = service.isReady();
      }
    }
    if (!timesReady.value) {
      await service.loadTimes();
      timesReady.value = service.isTimesReady();
    }
  }

  /** 按单词文本查音节条目 */
  function getEntry(word: string): SyllableEntry | undefined {
    return service.getEntry(word);
  }

  /** 按单词文本查音节字母列表 */
  function getSyllables(word: string): string[] | undefined {
    return service.getSyllables(word);
  }

  /** 是否具备切片发音所需的音素数据 */
  function canPlaySyllable(entry?: SyllableEntry): boolean {
    return Boolean(entry?.phones && entry?.syllablePhones);
  }

  /** 播放单词的某个音节片段 */
  function playSyllable(
    entry: SyllableEntry,
    word: string,
    index: number,
    onEnd?: () => void,
    onError?: (err: unknown) => void,
  ): Promise<boolean> {
    return player.playSyllable(entry, word, index, onEnd, onError);
  }

  return {
    ready,
    timesReady,
    ensureLoaded,
    getEntry,
    getSyllables,
    canPlaySyllable,
    playSyllable,
  };
}
