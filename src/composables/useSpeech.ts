/**
 * 发音按钮逻辑（架构 §4.3）。
 *
 * 发音策略：有道英音优先，失败自动回退系统 TTS。
 *  1. 先用 audioService 播有道英音（type=1，真人发音稳定）；
 *  2. 有道加载失败（生僻词 500 / 网络异常）时，静默回退 speechService TTS；
 *  3. 两者均不可用时，才进入 error 状态（AppToast 提示）。
 *
 * 对外 status（idle / speaking / error）与 error 契约保持不变。
 */
import { ref } from 'vue';
import { speech } from '@/services/speechService';
import { audio } from '@/services/audioService';
import type { SpeakOptions, SpeechService } from '@/services/speechService';
import type { Accent, AudioService } from '@/services/audioService';

export type SpeechStatus = 'idle' | 'speaking' | 'error';

const UNSUPPORTED_MESSAGE = '当前浏览器不支持发音，请使用 Chrome/Edge';
const SPEECH_ERROR_MESSAGE = '发音失败，请重试';

export function useSpeech(service: SpeechService = speech, audioService: AudioService = audio) {
  const status = ref<SpeechStatus>('idle');
  const error = ref<string | null>(null);

  /** TTS 兜底：复用 service.speak，状态经 opts 回调驱动 */
  function speakWithTtsFallback(text: string, opts: SpeakOptions): boolean {
    const ok = service.speak(text, {
      ...opts,
      onEnd: () => {
        status.value = 'idle';
        opts.onEnd?.();
      },
      onError: (event: unknown) => {
        status.value = 'error';
        error.value = SPEECH_ERROR_MESSAGE;
        opts.onError?.(event);
      },
    });

    if (ok) {
      status.value = 'speaking';
      return true;
    }

    status.value = 'error';
    error.value = UNSUPPORTED_MESSAGE;
    return false;
  }

  /**
   * 朗读文本。
   *
   * @param text  朗读文本（单词文本本身，非音标）
   * @param opts  朗读选项（accent 控制有道口音：uk=英式 / us=美式，默认 uk）
   * @returns 有道或 TTS 任一排入成功返回 true；两者均失败返回 false 并置 error
   */
  function speak(text: string, opts: SpeakOptions & { accent?: Accent } = {}): boolean {
    error.value = null;

    // 1) 有道英音优先
    if (audioService.isSupported()) {
      const started = audioService.play(
        text,
        opts.accent ?? 'uk',
        () => {
          status.value = 'idle';
          opts.onEnd?.();
        },
        () => {
          // 有道失败 → 静默回退 TTS（TTS 再失败才报错）
          speakWithTtsFallback(text, opts);
        },
      );
      if (started) {
        status.value = 'speaking';
        return true;
      }
    }

    // 2) 有道不可用（空文本 / 无 Audio）→ 回退 TTS
    return speakWithTtsFallback(text, opts);
  }

  /** 停止朗读并复位状态 */
  function stop(): void {
    service.stop();
    audioService.stop();
    status.value = 'idle';
    error.value = null;
  }

  return { status, error, speak, stop };
}
