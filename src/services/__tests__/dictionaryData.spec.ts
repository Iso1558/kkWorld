/**
 * 词典数据完整性测试：校验 word.segments（词根词缀切分字段）符合契约。
 *
 * 对应宪法铁律 1「数据即契约」——L3 数据结构变更必须有测试兜底：
 * 每个 word.segments 的片段必须按序严格拼接回原词，且 kind 取值合法。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { segmentsJoinToWord } from '@/utils/segments';
import type { DictionaryData, WordSegmentKind } from '@/types/dictionary';

const data = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/dictionary.json'), 'utf-8'),
) as DictionaryData;

const VALID_KINDS: readonly WordSegmentKind[] = ['root', 'prefix', 'suffix', 'other'];

describe('dictionary.json 的 segments 数据契约', () => {
  it('每个 word.segments 至少 2 段且按序拼接等于原词', () => {
    let checked = 0;
    for (const root of data.roots) {
      for (const word of root.words) {
        if (!word.segments) {
          continue;
        }
        checked += 1;
        expect(word.segments.length).toBeGreaterThanOrEqual(2);
        expect(segmentsJoinToWord(word.word, word.segments)).toBe(true);
      }
    }
    // 防止数据被清空后测试“空跑通过”
    expect(checked).toBeGreaterThan(1000);
  });

  it('每个片段 text 非空、kind 合法、meaning（若有）非空', () => {
    for (const root of data.roots) {
      for (const word of root.words) {
        for (const seg of word.segments ?? []) {
          expect(seg.text.length).toBeGreaterThan(0);
          expect(VALID_KINDS).toContain(seg.kind);
          if (seg.meaning !== undefined) {
            expect(seg.meaning.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('片段按序是原词的连续切片（含连字符词如 quasi-official）', () => {
    for (const root of data.roots) {
      for (const word of root.words) {
        if (!word.segments) {
          continue;
        }
        let pos = 0;
        const lower = word.word.toLowerCase();
        for (const seg of word.segments) {
          expect(lower.indexOf(seg.text.toLowerCase(), pos)).toBe(pos);
          pos += seg.text.length;
        }
        expect(pos).toBe(lower.length);
      }
    }
  });
});
