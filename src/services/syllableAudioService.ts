/**
 * 音节切片发音服务（二期-音节切词 · 语音联动）。
 *
 * 思路：整词音频（有道 dictvoice mp3）用 Web Audio API 解码后，
 * 按「音素权重」估算每个音节的时间戳，再用 AudioBufferSourceNode
 * 的 offset/duration 切片播放单个音节。
 *
 * 时间戳估算（纯函数，见 estimateSyllableTimes）：
 *   - 主重音元音（标记 1）权重高、弱读元音（标记 0）权重低；
 *   - 辅音权重低于元音；
 *   - 词首尾各留少量 padding 吸收静音/启动延迟。
 *
 * 属于 services 层：不依赖 Vue/reactivity/组件/store。
 * 浏览器能力通过可注入的 AudioEnvironment 提供，默认从 window 解析。
 */

import { audioUrl } from '@/utils/baseUrl';

import type { SyllableEntry } from '@/types/dictionary';

/** 音素重音权重（用于时间分配）：主重音 > 次重音 > 弱读 > 辅音 */
const PRIMARY_STRESS_WEIGHT = 1.8; // 标记 1（主重音）
const SECONDARY_STRESS_WEIGHT = 1.3; // 标记 2（次重音）
const UNSTRESSED_VOWEL_WEIGHT = 1.0; // 标记 0（弱读元音）
const CONSONANT_WEIGHT = 0.7; // 辅音
/** 词首/词尾 padding 占整段时长的比例（吸收静音与起播延迟） */
const LEADING_PAD_RATIO = 0.06;
const TRAILING_PAD_RATIO = 0.06;

/** 单个音素的重音标记（0/1/2） */
function stressOf(phone: string): number {
  const m = phone.match(/(\d)$/);
  return m ? Number(m[1]) : 0;
}

/** 音素是否为元音（去重音数字） */
const VOWEL_SET = new Set([
  'AA', 'AE', 'AH', 'AO', 'AW', 'AY',
  'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW',
]);

export function isVowelPhone(phone: string): boolean {
  return VOWEL_SET.has(phone.replace(/\d$/, ''));
}

/** 单个音素的时长权重 */
export function phoneWeight(phone: string): number {
  if (!isVowelPhone(phone)) return CONSONANT_WEIGHT;
  const stress = stressOf(phone);
  if (stress === 1) return PRIMARY_STRESS_WEIGHT;
  if (stress === 2) return SECONDARY_STRESS_WEIGHT;
  return UNSTRESSED_VOWEL_WEIGHT;
}

/** 一个音节（一组音素）的归一化时间区间 [start, end)，范围 0..1 */
export interface SyllableTimeSpan {
  start: number;
  end: number;
}

/**
 * 按音素权重估算每个音节在整词音频中的归一化时间区间。
 * @param phones  完整音素序列（含重音标记）
 * @param syllablePhones  每个音节的音素索引列表（与音节一一对应）
 * @returns 每个音节的 [start, end)，单位归一化（0..1），已扣除首尾 padding
 */
export function estimateSyllableTimes(
  phones: string[],
  syllablePhones: number[][],
): SyllableTimeSpan[] {
  const n = phones.length;
  if (n === 0 || syllablePhones.length === 0) return [];

  // 每个音素的权重
  const weights = phones.map(phoneWeight);
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  // 有效发音区间 = 整段去掉首尾 padding
  const lead = LEADING_PAD_RATIO;
  const trail = TRAILING_PAD_RATIO;
  const usable = 1 - lead - trail;

  // 每个音节在 usable 区间内的起止（按权重累计）
  const times: SyllableTimeSpan[] = [];
  for (const indices of syllablePhones) {
    // 该音节音素的权重区间
    const segWeight = indices.reduce((acc, idx) => acc + weights[idx], 0);
    // 音节起始的累计权重（到上一个音节结束为止）
    const startWeight = syllablePhones
      .slice(0, times.length)
      .reduce((acc, idxs) => acc + idxs.reduce((a, i) => a + weights[i], 0), 0);
    const startRatio = startWeight / totalWeight;
    const durRatio = segWeight / totalWeight;

    times.push({
      start: lead + startRatio * usable,
      end: lead + (startRatio + durRatio) * usable,
    });
  }

  return times;
}

/** 可注入的 Audio 环境（供单测） */
export interface SlicedAudioEnvironment {
  AudioContext?: new () => SlicedAudioContextLike;
}

export interface SlicedAudioContextLike {
  destination: unknown;
  decodeAudioData(data: ArrayBuffer): Promise<AudioBufferLike>;
  resume(): Promise<void> | void;
  close(): Promise<void> | void;
  createBufferSource(): SlicedAudioSourceLike;
}

export interface AudioBufferLike {
  duration: number;
}

export interface SlicedAudioSourceLike {
  buffer: unknown;
  connect(dest: unknown): void;
  start(when?: number, offset?: number, duration?: number): void;
  stop?(when?: number): void;
}

/**
 * 构造整词发音音频的本地路径。
 *
 * 由于有道 dictvoice 接口不带 CORS 头，浏览器 fetch 会被跨域拦截，
 * 无法用 decodeAudioData 切片。故音频已离线预下载到 public/audio/<word>.mp3，
 * 这里从同源路径加载，绕开 CORS。
 */
export function buildAudioUrl(word: string): string {
  return audioUrl(`${encodeURIComponent(word)}.mp3`);
}

/** 从全局解析 AudioContext；node 环境返回 null */
function resolveEnvironment(): SlicedAudioEnvironment | null {
  if (typeof window === 'undefined') return null;
  // @ts-expect-error 浏览器运行时存在 webkitAudioContext 等变体
  const Ctor = window.AudioContext || window.webkitAudioContext;
  return Ctor ? { AudioContext: Ctor } : null;
}

export class SyllableAudioService {
  private readonly env: SlicedAudioEnvironment | null;
  private ctx: SlicedAudioContextLike | null = null;
  private bufferCache = new Map<string, Promise<AudioBufferLike>>();
  private active: SlicedAudioSourceLike | null = null;
  /** 离线精确时间戳（word -> 每个音节 [start,end] 秒），由 syllableService.loadTimes 注入 */
  private timesMap: Record<string, [number, number][]> = {};

  constructor(environment: SlicedAudioEnvironment | null = resolveEnvironment()) {
    this.env = environment;
  }

  /** 注入离线精确时间戳（静音定界 + 权重内插结果） */
  setTimesMap(map: Record<string, [number, number][]>): void {
    this.timesMap = map;
  }

  isSupported(): boolean {
    return Boolean(this.env?.AudioContext);
  }

  private async getContext(): Promise<SlicedAudioContextLike> {
    if (!this.ctx) {
      if (!this.env?.AudioContext) throw new Error('当前浏览器不支持音频解码');
      this.ctx = new this.env.AudioContext();
    }
    // 自动播放策略：确保 context 处于 running
    const resumeResult = this.ctx.resume();
    if (resumeResult instanceof Promise) {
      await resumeResult.catch(() => undefined);
    }
    return this.ctx;
  }

  /** 下载并解码整词音频（带缓存，从同源 /audio/ 加载） */
  private async loadBuffer(word: string): Promise<AudioBufferLike> {
    if (!this.bufferCache.has(word)) {
      const p = (async () => {
        const res = await fetch(buildAudioUrl(word));
        if (!res.ok) throw new Error(`音频加载失败: ${res.status}`);
        const buf = await res.arrayBuffer();
        const ctx = await this.getContext();
        return ctx.decodeAudioData(buf);
      })();
      this.bufferCache.set(word, p);
    }
    return this.bufferCache.get(word)!;
  }

  /**
   * 播放单词的某个音节片段。
   * @param entry   音节数据（含 phones + syllablePhones）
   * @param word    单词文本
   * @param index   要播放的音节序号
   * @param accent  口音
   * @param onEnd   播放结束回调
   * @param onError 播放失败回调
   */
  async playSyllable(
    entry: SyllableEntry,
    word: string,
    index: number,
    onEnd?: () => void,
    onError?: (err: unknown) => void,
  ): Promise<boolean> {
    if (!this.isSupported()) {
      onError?.(new Error('当前浏览器不支持音频切片'));
      return false;
    }
    if (!entry.phones || !entry.syllablePhones) {
      onError?.(new Error('该单词缺少切片发音数据'));
      return false;
    }
    if (index < 0 || index >= entry.syllablePhones.length) {
      onError?.(new Error('音节序号越界'));
      return false;
    }

    try {
      const buffer = await this.loadBuffer(word);
      const times = estimateSyllableTimes(entry.phones, entry.syllablePhones);
      const span = times[index];
      if (!span) {
        onError?.(new Error('无法定位音节时间'));
        return false;
      }
      // 优先用离线精确时间戳（静音定界 + 权重内插），否则用运行时权重估算
      const precise = this.timesMap[word]?.[index];
      const offset = precise ? precise[0] : span.start * buffer.duration;
      const duration = precise
        ? precise[1] - precise[0]
        : (span.end - span.start) * buffer.duration;
      if (duration <= 0) {
        onError?.(new Error('音节时长为空'));
        return false;
      }

      const ctx = await this.getContext();
      // 停掉上一条，避免叠加
      this.stop();

      const source = this.createSource(ctx, buffer);
      source.connect(ctx.destination);
      source.start(0, offset, duration);
      this.active = source;
      // 用 duration 估算结束回调（AudioBufferSourceNode 无 onended 时长回调，
      // 但 start 的 duration 结束后会触发 onended；此处用计时兜底）
      const timer = window.setTimeout(() => {
        if (this.active === source) this.active = null;
        onEnd?.();
      }, duration * 1000 + 50);
      void timer;
      return true;
    } catch (err) {
      onError?.(err);
      return false;
    }
  }

  /** 创建可切片播放的 source（便于测试注入） */
  private createSource(ctx: SlicedAudioContextLike, buffer: AudioBufferLike): SlicedAudioSourceLike {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    return source;
  }

  /** 停止当前播放 */
  stop(): void {
    if (this.active) {
      try {
        this.active.stop?.();
      } catch {
        /* 已停止则忽略 */
      }
      this.active = null;
    }
  }
}

/** 单例 */
export const syllableAudio = new SyllableAudioService();
