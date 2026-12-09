/**
 * 语音合成封装（架构 §4.3）。
 *
 * 封装 Web Speech API 的 SpeechSynthesis：朗读对象统一使用单词文本本身
 * （word 字段），不使用音标字符串（音标无法被 TTS 正确朗读）。
 *
 * 本文件属于 services 层：不依赖 Vue/reactivity/组件/store。
 * 为便于单测，浏览器能力通过可注入的 `SpeechEnvironment` 提供，默认从 window 解析。
 */

/** 语音合成 voice 最小接口 */
export interface SpeechSynthesisVoiceLike {
  readonly name: string;
  readonly lang: string;
  readonly default: boolean;
  readonly localService: boolean;
}

/** SpeechSynthesisUtterance 最小接口（含事件回调，供 useSpeech 监听状态） */
export interface SpeechSynthesisUtteranceLike {
  text: string;
  lang: string;
  rate: number;
  voice: SpeechSynthesisVoiceLike | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: unknown) => void) | null;
}

/** SpeechSynthesis 最小接口 */
export interface SpeechSynthesisLike {
  cancel(): void;
  speak(utterance: SpeechSynthesisUtteranceLike): void;
  getVoices(): SpeechSynthesisVoiceLike[];
  onvoiceschanged: (() => void) | null;
}

/** 可注入的浏览器语音环境 */
export interface SpeechEnvironment {
  speechSynthesis?: SpeechSynthesisLike;
  SpeechSynthesisUtterance?: new (text: string) => SpeechSynthesisUtteranceLike;
}

/** 朗读选项 */
export interface SpeakOptions {
  /** 语速，默认 0.9（稍慢更清晰） */
  rate?: number;
  /** 语言，默认 en-GB（英式发音） */
  lang?: string;
  /** 开始朗读回调 */
  onStart?: () => void;
  /** 朗读结束回调 */
  onEnd?: () => void;
  /** 朗读出错回调 */
  onError?: (event: unknown) => void;
}

const DEFAULT_RATE = 0.9;
const DEFAULT_LANG = 'en-GB';

/** 从全局 window 解析浏览器语音环境；node 环境（无 window）返回 null */
function resolveEnvironment(): SpeechEnvironment | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return window as unknown as SpeechEnvironment;
}

export class SpeechService {
  private readonly env: SpeechEnvironment | null;
  private voice: SpeechSynthesisVoiceLike | null = null;

  constructor(environment: SpeechEnvironment | null = resolveEnvironment()) {
    this.env = environment;
    if (this.env?.speechSynthesis) {
      // voices 异步加载，需监听 voiceschanged 后重新选声
      this.env.speechSynthesis.onvoiceschanged = () => this.pickVoice();
      this.pickVoice();
    }
  }

  /** 浏览器是否支持语音合成（等价架构 §4.3 的 `'speechSynthesis' in window`） */
  isSupported(): boolean {
    return Boolean(this.env?.speechSynthesis);
  }

  /**
   * 朗读一段文本（单词文本，非音标）。
   *
   * @returns 成功排入朗读返回 true；不支持 / 无引擎 / 空文本时返回 false（由 UI 提示降级）
   */
  speak(text: string, opts: SpeakOptions = {}): boolean {
    const synth = this.env?.speechSynthesis;
    const Utterance = this.env?.SpeechSynthesisUtterance;
    if (!synth || !Utterance || !text.trim()) {
      return false;
    }

    // 连续点击取消上一条，避免语音堆叠
    synth.cancel();
    const utterance = new Utterance(text);
    utterance.lang = opts.lang ?? DEFAULT_LANG;
    utterance.rate = opts.rate ?? DEFAULT_RATE;
    utterance.onstart = opts.onStart ?? null;
    utterance.onend = opts.onEnd ?? null;
    utterance.onerror = opts.onError ?? null;
    if (this.voice) {
      utterance.voice = this.voice;
    }
    synth.speak(utterance);
    return true;
  }

  /** 停止当前朗读 */
  stop(): void {
    this.env?.speechSynthesis?.cancel();
  }

  /** 选声策略：优先 en-GB（英式） → 任意英语 → 首个可用语音 */
  private pickVoice(): void {
    const voices = this.env?.speechSynthesis?.getVoices() ?? [];
    this.voice =
      voices.find((voice) => voice.lang === 'en-GB') ??
      voices.find((voice) => voice.lang.startsWith('en-GB')) ??
      voices.find((voice) => voice.lang.startsWith('en')) ??
      voices[0] ??
      null;
  }
}

/** 单例，供 composable 层引用 */
export const speech = new SpeechService();
