import { describe, expect, it, vi } from 'vitest';
import { SpeechService } from '../speechService';
import type {
  SpeechEnvironment,
  SpeechSynthesisLike,
  SpeechSynthesisUtteranceLike,
  SpeechSynthesisVoiceLike,
} from '../speechService';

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

function makeVoice(lang: string, name = lang): SpeechSynthesisVoiceLike {
  return { name, lang, default: false, localService: true };
}

function makeSynth(voices: SpeechSynthesisVoiceLike[] = []) {
  const cancel = vi.fn<() => void>();
  const speak = vi.fn<(utterance: SpeechSynthesisUtteranceLike) => void>();
  const getVoices = vi.fn<() => SpeechSynthesisVoiceLike[]>(() => voices);
  const synth: SpeechSynthesisLike = { cancel, speak, getVoices, onvoiceschanged: null };
  return { synth, cancel, speak, getVoices };
}

function makeEnv(synth: SpeechSynthesisLike): SpeechEnvironment {
  return { speechSynthesis: synth, SpeechSynthesisUtterance: FakeUtterance };
}

describe('SpeechService', () => {
  it('isSupported：有 speechSynthesis 为 true，缺环境为 false', () => {
    expect(new SpeechService(null).isSupported()).toBe(false);
    expect(new SpeechService({}).isSupported()).toBe(false);
    const { synth } = makeSynth();
    expect(new SpeechService({ speechSynthesis: synth }).isSupported()).toBe(true);
  });

  it('不支持时 speak 返回 false 且不抛错', () => {
    const service = new SpeechService(null);
    expect(service.speak('hello')).toBe(false);
  });

  it('有 speechSynthesis 但缺 Utterance 构造器时返回 false', () => {
    const { synth, speak } = makeSynth();
    const service = new SpeechService({ speechSynthesis: synth });
    expect(service.speak('hello')).toBe(false);
    expect(speak).not.toHaveBeenCalled();
  });

  it('空文本返回 false', () => {
    const { synth } = makeSynth();
    const service = new SpeechService(makeEnv(synth));
    expect(service.speak('   ')).toBe(false);
  });

  it('speak 先 cancel 再朗读，utterance 默认 text/lang/rate 正确', () => {
    const { synth, cancel, speak } = makeSynth();
    const service = new SpeechService(makeEnv(synth));

    expect(service.speak('spectator')).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledTimes(1);

    const utterance = speak.mock.calls[0][0];
    expect(utterance.text).toBe('spectator');
    expect(utterance.lang).toBe('en-US');
    expect(utterance.rate).toBe(0.9);
  });

  it('自定义 rate/lang 生效', () => {
    const { synth, speak } = makeSynth();
    const service = new SpeechService(makeEnv(synth));

    service.speak('agent', { rate: 1.2, lang: 'en-GB' });
    const utterance = speak.mock.calls[0][0];
    expect(utterance.rate).toBe(1.2);
    expect(utterance.lang).toBe('en-GB');
  });

  it('优先选择 en-US 语音', () => {
    const enGB = makeVoice('en-GB');
    const enUS = makeVoice('en-US');
    const { synth, speak } = makeSynth([enGB, enUS]);
    const service = new SpeechService(makeEnv(synth));

    service.speak('word');
    expect(speak.mock.calls[0][0].voice).toBe(enUS);
  });

  it('voiceschanged 触发重新选声', () => {
    const enGB = makeVoice('en-GB');
    const enUS = makeVoice('en-US');
    const getVoices = vi
      .fn<() => SpeechSynthesisVoiceLike[]>()
      .mockReturnValueOnce([enGB])
      .mockReturnValueOnce([enUS, enGB]);
    const speak = vi.fn<(utterance: SpeechSynthesisUtteranceLike) => void>();
    const synth: SpeechSynthesisLike = {
      cancel: vi.fn<() => void>(),
      speak,
      getVoices,
      onvoiceschanged: null,
    };
    const service = new SpeechService(makeEnv(synth));

    synth.onvoiceschanged?.();
    service.speak('word');
    expect(speak.mock.calls[0][0].voice).toBe(enUS);
  });

  it('stop 调用 cancel', () => {
    const { synth, cancel } = makeSynth();
    const service = new SpeechService(makeEnv(synth));
    service.stop();
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});
