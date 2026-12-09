import { describe, expect, it, vi } from 'vitest';
import { AudioService, buildYoudaoUrl } from '../audioService';
import type { AudioPlayer, AudioEnvironment } from '../audioService';

/** 可被测试捕获的 Audio mock */
class FakeAudio implements AudioPlayer {
  src = '';
  playbackRate = 1;
  onended: (() => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  play = vi.fn<() => Promise<void>>(() => Promise.resolve());
  pause = vi.fn<() => void>();

  constructor(src?: string) {
    if (src) this.src = src;
  }
}

function makeEnv() {
  const AudioCtor = vi.fn<(src?: string) => FakeAudio>((src) => new FakeAudio(src));
  const env: AudioEnvironment = { Audio: AudioCtor as unknown as new (src?: string) => AudioPlayer };
  return { env, AudioCtor };
}

describe('buildYoudaoUrl', () => {
  it('默认英音 type=1 并编码单词', () => {
    expect(buildYoudaoUrl('biology')).toBe(
      'https://dict.youdao.com/dictvoice?audio=biology&type=1',
    );
  });

  it('美音 type=2', () => {
    expect(buildYoudaoUrl('biology', 'us')).toBe(
      'https://dict.youdao.com/dictvoice?audio=biology&type=2',
    );
  });

  it('空格/特殊字符被编码', () => {
    expect(buildYoudaoUrl('ice cream')).toContain('ice%20cream');
  });
});

describe('AudioService', () => {
  it('isSupported：有 Audio 为 true，缺环境为 false', () => {
    expect(new AudioService(null).isSupported()).toBe(false);
    expect(new AudioService({}).isSupported()).toBe(false);
    expect(new AudioService({ Audio: FakeAudio }).isSupported()).toBe(true);
  });

  it('空文本返回 false 且不播放', () => {
    const { env, AudioCtor } = makeEnv();
    const service = new AudioService(env);
    expect(service.play('   ')).toBe(false);
    expect(AudioCtor).not.toHaveBeenCalled();
  });

  it('无 Audio 构造器时返回 false', () => {
    const service = new AudioService({});
    expect(service.play('biology')).toBe(false);
  });

  it('play 设置 src 为有道 URL 且调用 play()', () => {
    const { env, AudioCtor } = makeEnv();
    const service = new AudioService(env);
    expect(service.play('biology')).toBe(true);

    const audio = AudioCtor.mock.results[0].value as FakeAudio;
    expect(audio.src).toBe('https://dict.youdao.com/dictvoice?audio=biology&type=1');
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it('连续播放先 pause 上一条', () => {
    const { env, AudioCtor } = makeEnv();
    const service = new AudioService(env);
    service.play('agent');
    service.play('agency');

    const first = AudioCtor.mock.results[0].value as FakeAudio;
    expect(first.pause).toHaveBeenCalledTimes(1);
  });

  it('onended 触发用户回调并清空 current', () => {
    const { env, AudioCtor } = makeEnv();
    const service = new AudioService(env);
    const onEnd = vi.fn<() => void>();
    service.play('agent', 'uk', onEnd);

    const audio = AudioCtor.mock.results[0].value as FakeAudio;
    audio.onended?.();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('onerror 触发用户回调', () => {
    const { env, AudioCtor } = makeEnv();
    const service = new AudioService(env);
    const onError = vi.fn<(event: unknown) => void>();
    service.play('zxcvbnmasdf', 'uk', undefined, onError);

    const audio = AudioCtor.mock.results[0].value as FakeAudio;
    audio.onerror?.('load error');
    expect(onError).toHaveBeenCalledWith('load error');
  });

  it('stop 暂停当前播放', () => {
    const { env, AudioCtor } = makeEnv();
    const service = new AudioService(env);
    service.play('agent');
    service.stop();

    const audio = AudioCtor.mock.results[0].value as FakeAudio;
    // 首条播放 current 为 null，play 内不 pause；仅 stop 触发一次 pause
    expect(audio.pause).toHaveBeenCalledTimes(1);
  });
});
