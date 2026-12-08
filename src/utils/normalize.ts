/**
 * 词根/单词文本归一化（无状态纯函数）。
 *
 * 规则：转小写后仅保留 a-z，去除 `/`、`-`、`()`、空格等符号。
 * 保证 `Spect` / `spect-` / `SPECT` / `act/ag` / `hyster(o)-` 均归一为一致形态，
 * 供 dictionaryService 建索引与查询使用（架构 §3.2）。
 *
 * @param text 原始词根/单词文本
 * @returns 归一化后的纯小写字母串
 */
export function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z]/g, '');
}
