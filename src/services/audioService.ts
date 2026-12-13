/**
 * 有道英音播放封装（发音方案 B · 路线 A）。
 *
 * 通过 <audio> 直接播放有道词典的真人英音 mp3，避免系统 TTS 发音不一致。
 * 直连 <audio src> 不受 CORS 限制（媒体标签特权），因此无需服务端代理。
 *
 * 本文件属于 services 层：不依赖 Vue/reactivity/组件/store。
 * 为便于单测，浏览器能力通过可注入的 `AudioEnvironment` 提供，默认从 window 解析。
 */

import { audioUrl } from '@/utils/baseUrl';


/** 可注入的最小 Audio 播放器接口（对标 HTMLAudioElement 播放所需子集） */
export interface AudioPlayer {
  /** 播放地址（有道 dictvoice URL 或任意 mp3） */
  src: string;
  /** 播放速率，默认 1.0 */
  playbackRate: number;
  /** 播放成功回调 */
  onended: ((event: Event) => void) | null;
  /** 加载/播放失败回调（触发后走 TTS 兜底） */
  onerror: ((event: Event) => void) | null;
  /** 开始播放，返回 Promise（被浏览器拦截时 reject） */
  play(): Promise<void>;
  /** 暂停播放 */
  pause(): void;
}

/** 可注入的 Audio 环境 */
export interface AudioEnvironment {
  /** Audio 构造器；node 环境（无 window）时缺省，由 resolveEnvironment 返回 null */
  Audio?: new (src?: string) => AudioPlayer;
}

/** 发音口音：uk = 英式（type=1），us = 美式（type=2） */
export type Accent = 'uk' | 'us';

/** 有道发音接口基础地址 */
const YD_VOICE_BASE = 'https://dict.youdao.com/dictvoice';

/** 口音 → 有道 type 参数映射 */
const ACCENT_TYPE: Record<Accent, 1 | 2> = { uk: 1, us: 2 };

/** 默认口音（英式发音） */
const DEFAULT_ACCENT: Accent = 'uk';

/** 从全局 window 解析 Audio 构造器；node 环境（无 window）返回 null */
function resolveEnvironment(): AudioEnvironment | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return { Audio: window.Audio };
}

/** 构造有道发音 URL：https://dict.youdao.com/dictvoice?audio=<词>&type=<1|2> */
export function buildYoudaoUrl(word: string, accent: Accent = DEFAULT_ACCENT): string {
  return `${YD_VOICE_BASE}?audio=${encodeURIComponent(word)}&type=${ACCENT_TYPE[accent]}`;
}

/**
 * 构造本地预打包音频路径（三期 · 路线 B）。
 * 全库单词英音已离线下载到 public/audio/<word小写>.mp3（见 scripts/fetch_audio_full.py），
 * 文件名统一小写，故此处 toLowerCase 对齐，避免大小写敏感文件系统 404。
 */
export function buildLocalAudioUrl(word: string): string {
  return audioUrl(`${encodeURIComponent(word.toLowerCase())}.mp3`);
}

export class AudioService {
  private readonly env: AudioEnvironment | null;
  private current: AudioPlayer | null = null;

  constructor(environment: AudioEnvironment | null = resolveEnvironment()) {
    this.env = environment;
  }

  /** 浏览器是否支持 Audio 播放 */
  isSupported(): boolean {
    return Boolean(this.env?.Audio);
  }

  /**
   * 播放单词发音（三期改造后：优先本地预打包音频，失败回退有道在线）。
   *
   * @param word    单词文本（非音标）
   * @param accent  口音：uk=英式 / us=美式，默认 uk（仅在线兜底时生效）
   * @param onEnd   播放结束回调（用于调用方复位状态）
   * @param onError 播放失败回调（用于调用方走下一级兜底）
   * @returns 排入播放成功返回 true；不支持 / 空文本返回 false（由调用方决定是否走 TTS 兜底）
   */
  play(
    word: string,
    accent: Accent = DEFAULT_ACCENT,
    onEnd?: () => void,
    onError?: (event: unknown) => void,
  ): boolean {
    const AudioCtor = this.env?.Audio;
    if (!AudioCtor || !word.trim()) {
      return false;
    }

    // 连续点击先停上一条，避免声音叠加
    this.current?.pause();

    const audio = new AudioCtor(buildLocalAudioUrl(word.trim()));
    audio.playbackRate = 1.0;
    audio.onended = () => {
      this.current = null;
      onEnd?.();
    };
    audio.onerror = () => {
      // 本地音频缺失/加载失败 → 回退有道在线直连
      this.current?.pause();
      this.current = null;
      this.playRemote(word, accent, onEnd, onError);
    };
    this.current = audio;

    // play() 返回 Promise；同步失败（如自动播放策略拦截）用 catch 吞掉，
    // 由 onerror / 调用方的兜底逻辑处理，不向上抛未捕获异常
    void audio.play().catch(() => {
      /* 播放被拦截或资源加载失败，交由 onerror 兜底 */
    });

    return true;
  }

  /** 播放有道在线发音（本地音频缺失时的二级兜底） */
  private playRemote(
    word: string,
    accent: Accent,
    onEnd?: () => void,
    onError?: (event: unknown) => void,
  ): void {
    const AudioCtor = this.env?.Audio;
    if (!AudioCtor) {
      onError?.(new Event('no-audio'));
      return;
    }
    const audio = new AudioCtor(buildYoudaoUrl(word.trim(), accent));
    audio.playbackRate = 1.0;
    audio.onended = () => {
      this.current = null;
      onEnd?.();
    };
    audio.onerror = (event) => {
      this.current = null;
      onError?.(event);
    };
    this.current = audio;
    void audio.play().catch(() => {
      /* 由 onerror 兜底 */
    });
  }

  /** 停止当前播放 */
  stop(): void {
    this.current?.pause();
    this.current = null;
  }
}

/** 单例，供 composable 层引用 */
export const audio = new AudioService();
