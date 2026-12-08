import { describe, expect, it, vi } from 'vitest';
import { SpeechService } from '@/services/speechService';
import type {
  SpeechSynthesisLike,
  SpeechSynthesisUtteranceLike,
  SpeechSynthesisVoiceLike,
} from '@/services/speechService';
import { useSpeech } from '../useSpeech';

/** 可被测试捕获的 utterance mock */
class FakeUtterance implements SpeechSynthesisUtteranceLike {
  text: string;
  lang = '';
  rate = 1;
  voice: SpeechSynthesisVoiceLike | null = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

function makeService(): { service: SpeechService; cancel: ReturnType<typeof vi.fn>; speak: ReturnType<typeof vi.fn> } {
  const cancel = vi.fn<() => void>();
  const speak = vi.fn<(utterance: SpeechSynthesisUtteranceLike) => void>();
  const getVoices = vi.fn<() => SpeechSynthesisVoiceLike[]>(() => []);
  const synth: SpeechSynthesisLike = { cancel, speak, getVoices, onvoiceschanged: null };
  const service = new SpeechService({
    speechSynthesis: synth,
    SpeechSynthesisUtterance: FakeUtterance,
  });
  return { service, cancel, speak };
}

describe('useSpeech', () => {
  it('朗读成功进入 speaking 状态', () => {
    const { service } = makeService();
    const { status, error, speak } = useSpeech(service);
    expect(speak('hello')).toBe(true);
    expect(status.value).toBe('speaking');
    expect(error.value).toBeNull();
  });

  it('不支持时返回 false 并置 error', () => {
    const service = new SpeechService(null);
    const { status, error, speak } = useSpeech(service);
    expect(speak('hello')).toBe(false);
    expect(status.value).toBe('error');
    expect(error.value).toBe('当前浏览器不支持发音，请使用 Chrome/Edge');
  });

  it('朗读结束（onend）回到 idle', () => {
    const { service, speak: speakFn } = makeService();
    const { status, speak } = useSpeech(service);
    speak('hello');
    speakFn.mock.calls[0][0].onend?.();
    expect(status.value).toBe('idle');
  });

  it('朗读出错（onerror）置 error', () => {
    const { service, speak: speakFn } = makeService();
    const { status, error, speak } = useSpeech(service);
    speak('hello');
    speakFn.mock.calls[0][0].onerror?.('synthesis error');
    expect(status.value).toBe('error');
    expect(error.value).toBe('发音失败，请重试');
  });

  it('stop 取消朗读并回到 idle', () => {
    const { service, cancel } = makeService();
    const { status, speak, stop } = useSpeech(service);
    speak('hello');
    // 清空 speak 内部 cancel 的调用记录，隔离出 stop 的调用
    cancel.mockClear();
    stop();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(status.value).toBe('idle');
  });

  it('透传用户 onEnd 回调', () => {
    const { service, speak: speakFn } = makeService();
    const onEnd = vi.fn<() => void>();
    const { speak } = useSpeech(service);
    speak('hello', { onEnd });
    speakFn.mock.calls[0][0].onend?.();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
