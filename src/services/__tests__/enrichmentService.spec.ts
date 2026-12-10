import { describe, expect, it } from 'vitest';
import { EnrichmentService } from '../enrichmentService';
import type { YoudaoEnrichmentMap } from '@/types/dictionary';

function makeService(data: YoudaoEnrichmentMap = {}) {
  const service = new EnrichmentService(async () => ({
    ok: true,
    status: 200,
    json: async () => data,
  }));
  return service;
}

const sample: YoudaoEnrichmentMap = {
  agent: {
    word: 'agent',
    ukphone: 'ˈeɪdʒənt',
    etymZh: '来自词根ag, 做, 同act.',
    phrases: [{ phrase: 'travel agent', meaning: '旅行社' }],
    examples: [{ en: 'My agent has pitched the idea.', zh: '我的代理人已力荐这个想法。' }],
  },
};

describe('EnrichmentService', () => {
  it('加载后可按词查询增强数据', async () => {
    const service = makeService(sample);
    expect(service.isReady()).toBe(false);
    await service.load('/data/youdao-enrich.json');
    expect(service.isReady()).toBe(true);
    expect(service.getEnrichment('agent')?.etymZh).toBe('来自词根ag, 做, 同act.');
    expect(service.getEnrichment('agent')?.phrases).toHaveLength(1);
    expect(service.getEnrichment('agent')?.examples).toHaveLength(1);
  });

  it('查询不存在的词返回 undefined', async () => {
    const service = makeService(sample);
    await service.load('/data/youdao-enrich.json');
    expect(service.getEnrichment('nonexistent')).toBeUndefined();
  });

  it('加载失败抛错', async () => {
    const service = new EnrichmentService(async () => ({
      ok: false,
      status: 404,
      json: async () => ({}),
    }));
    await expect(service.load('/bad')).rejects.toThrow('404');
    expect(service.isReady()).toBe(false);
  });

  it('空数据加载成功且查询为空', async () => {
    const service = makeService({});
    await service.load('/data/youdao-enrich.json');
    expect(service.isReady()).toBe(true);
    expect(service.getEnrichment('agent')).toBeUndefined();
  });
});
