/**
 * 词根词缀切分片段校验（无状态纯函数，供 UI 防御性判断与数据测试复用）。
 */
import type { WordSegment } from '@/types/dictionary';

/**
 * 校验切分片段按序拼接后是否严格等于原词（大小写不敏感）。
 *
 * @param word 原词文本
 * @param segments 切分片段
 * @returns 各片段 text 按序拼接后与原词（忽略大小写）完全一致
 */
export function segmentsJoinToWord(word: string, segments: WordSegment[]): boolean {
  return segments.map((s) => s.text).join('').toLowerCase() === word.toLowerCase();
}

/**
 * 判断单词是否具备可展示的切词（>=2 个片段且能拼接回原词）。
 */
export function canSplitWord(word: string, segments?: WordSegment[]): boolean {
  return !!segments && segments.length >= 2 && segmentsJoinToWord(word, segments);
}
