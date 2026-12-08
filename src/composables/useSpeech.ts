/**
 * 发音按钮逻辑（架构 §4.3）。
 *
 * 包装 speechService，提供朗读状态（idle / speaking / error）。
 * 失败时返回错误状态供组件展示（AppToast 提示）。
 */
import { ref } from 'vue';
import { speech } from '@/services/speechService';
import type { SpeakOptions, SpeechService } from '@/services/speechService';

export type SpeechStatus = 'idle' | 'speaking' | 'error';

const UNSUPPORTED_MESSAGE = '当前浏览器不支持发音，请使用 Chrome/Edge';
const SPEECH_ERROR_MESSAGE = '发音失败，请重试';

export function useSpeech(service: SpeechService = speech) {
  const status = ref<SpeechStatus>('idle');
  const error = ref<string | null>(null);

  /**
   * 朗读文本。
   *
   * @returns 排入朗读成功返回 true；不支持时返回 false 并置 error 状态
   */
  function speak(text: string, opts: SpeakOptions = {}): boolean {
    error.value = null;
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

  /** 停止朗读并复位状态 */
  function stop(): void {
    service.stop();
    status.value = 'idle';
    error.value = null;
  }

  return { status, error, speak, stop };
}
