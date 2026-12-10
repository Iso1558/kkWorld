import { describe, expect, it } from 'vitest';
import { SyllableService } from '../syllableService';
import type { SyllableMap } from '@/types/dictionary';

function makeService(data: SyllableMap = {}) {
  const service = new SyllableService(async () => ({
    ok: true,
    status: 200,
    json: async () => data,
  }));
  return service;
}

const sample: SyllableMap = {
  utensil: {
    syllables: ['u', 'ten', 'sil'],
    phones: ['Y', 'UW0', 'T', 'EH1', 'N', 'S', 'AH0', 'L'],
    syllablePhones: [[0, 1], [2, 3, 4], [5, 6, 7]],
  },
  agent: { syllables: ['a', 'gent'] },
};

describe('SyllableService', () => {
  it('加载后可按词查询音节列表', async () => {
    const service = makeService(sample);
    expect(service.isReady()).toBe(false);
    await service.load('/data/syllables.json');
    expect(service.isReady()).toBe(true);
    expect(service.getSyllables('utensil')).toEqual(['u', 'ten', 'sil']);
    expect(service.getSyllables('agent')).toEqual(['a', 'gent']);
  });

  it('getEntry 返回完整条目（含音素字段）', async () => {
    const service = makeService(sample);
    await service.load('/data/syllables.json');
    const entry = service.getEntry('utensil');
    expect(entry?.phones).toEqual(['Y', 'UW0', 'T', 'EH1', 'N', 'S', 'AH0', 'L']);
    expect(entry?.syllablePhones).toEqual([[0, 1], [2, 3, 4], [5, 6, 7]]);
    // 无音素字段的词，phones 为 undefined
    expect(service.getEntry('agent')?.phones).toBeUndefined();
  });

  it('查询不存在的词返回 undefined', async () => {
    const service = makeService(sample);
    await service.load('/data/syllables.json');
    expect(service.getSyllables('nonexistent')).toBeUndefined();
    expect(service.getEntry('nonexistent')).toBeUndefined();
  });

  it('加载失败抛错', async () => {
    const service = new SyllableService(async () => ({
      ok: false,
      status: 404,
      json: async () => ({}),
    }));
    await expect(service.load('/bad')).rejects.toThrow('404');
    expect(service.isReady()).toBe(false);
  });

  it('空数据加载成功且查询为空', async () => {
    const service = makeService({});
    await service.load('/data/syllables.json');
    expect(service.isReady()).toBe(true);
    expect(service.getSyllables('agent')).toBeUndefined();
  });
});
