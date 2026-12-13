import { describe, expect, it, vi } from 'vitest';
import { AudioService, buildYoudaoUrl, buildLocalAudioUrl } from '../audioService';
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

describe('buildLocalAudioUrl', () => {
  it('构造本地路径并统一小写文件名', () => {
    expect(buildLocalAudioUrl('biology')).toBe('/audio/biology.mp3');
    expect(buildLocalAudioUrl('Biology')).toBe('/audio/biology.mp3');
  });

  it('特殊字符被编码但保留小写', () => {
    expect(buildLocalAudioUrl('ice cream')).toBe('/audio/ice%20cream.mp3');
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

  it('play 优先设置 src 为本地音频路径并调用 play()', () => {
    const { env, AudioCtor } = makeEnv();
    const service = new AudioService(env);
    expect(service.play('biology')).toBe(true);

    const audio = AudioCtor.mock.results[0].value as FakeAudio;
    expect(audio.src).toBe('/audio/biology.mp3');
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

  it('本地音频加载失败时回退有道在线直连', () => {
    const { env, AudioCtor } = makeEnv();
    const service = new AudioService(env);
    service.play('biology', 'uk');

    // 第一条是本地音频
    const local = AudioCtor.mock.results[0].value as FakeAudio;
    expect(local.src).toBe('/audio/biology.mp3');

    // 模拟本地加载失败 → 应回退有道在线
    local.onerror?.('local load error');

    const remote = AudioCtor.mock.results[1].value as FakeAudio;
    expect(remote.src).toBe('https://dict.youdao.com/dictvoice?audio=biology&type=1');
  });

  it('本地与有道均失败时才触发用户 onError', () => {
    const { env, AudioCtor } = makeEnv();
    const service = new AudioService(env);
    const onError = vi.fn<(event: unknown) => void>();
    service.play('zxcvbnmasdf', 'uk', undefined, onError);

    // 本地失败 → 回退有道
    const local = AudioCtor.mock.results[0].value as FakeAudio;
    local.onerror?.('local error');

    // 有道也失败 → 触发用户 onError
    const remote = AudioCtor.mock.results[1].value as FakeAudio;
    remote.onerror?.('remote error');
    expect(onError).toHaveBeenCalledWith('remote error');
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
