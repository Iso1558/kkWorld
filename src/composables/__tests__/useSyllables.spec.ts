import { describe, expect, it, vi } from 'vitest';
import { useSyllables, type SyllablePlayer } from '@/composables/useSyllables';
import { SyllableService, type SyllableFetcher } from '@/services/syllableService';
import type { SyllableEntry } from '@/types/dictionary';

function okFetcher(map: Record<string, unknown>): SyllableFetcher {
  return vi.fn(async () => ({ ok: true, status: 200, json: async () => map }));
}

const entry: SyllableEntry = {
  syllables: ['u', 'ten', 'sil'],
  phones: ['Y', 'UW0', 'T'],
  syllablePhones: [[0], [1], [2]],
};

describe('useSyllables', () => {
  it('ensureLoaded 加载音节与时间戳，getEntry/canPlaySyllable 正确', async () => {
    const fetcher: SyllableFetcher = vi.fn(async (url: string) => {
      if (url.includes('syllable_times')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ utensil: { times: [[0, 0.2]], total: 0.2 } }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ utensil: entry }) };
    });
    const service = new SyllableService(fetcher);
    const { ready, timesReady, getEntry, canPlaySyllable, ensureLoaded } = useSyllables(service);

    expect(ready.value).toBe(false);
    await ensureLoaded();
    expect(ready.value).toBe(true);
    expect(timesReady.value).toBe(true);

    const got = getEntry('utensil');
    expect(got?.syllables).toEqual(['u', 'ten', 'sil']);
    expect(canPlaySyllable(got)).toBe(true);
    expect(canPlaySyllable({ syllables: ['a'] })).toBe(false);
  });

  it('playSyllable 委托给注入的 player', async () => {
    const service = new SyllableService(okFetcher({}));
    const play = vi.fn(async () => true);
    const player: SyllablePlayer = { playSyllable: play };
    const { playSyllable } = useSyllables(service, player);

    await playSyllable(entry, 'utensil', 0);
    expect(play).toHaveBeenCalledWith(entry, 'utensil', 0, undefined, undefined);
  });
});
