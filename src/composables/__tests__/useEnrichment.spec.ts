import { describe, expect, it, vi } from 'vitest';
import { useEnrichment } from '@/composables/useEnrichment';
import { EnrichmentService, type EnrichFetcher } from '@/services/enrichmentService';

function okFetcher(map: Record<string, unknown>): EnrichFetcher {
  return vi.fn(async () => ({ ok: true, status: 200, json: async () => map }));
}

describe('useEnrichment', () => {
  it('ensureLoaded 后 ready=true 且可按单词查询增强数据', async () => {
    const fetcher = okFetcher({ agent: { word: 'agent', etymZh: '做事的人' } });
    const service = new EnrichmentService(fetcher);
    const { ready, getEnrichment, ensureLoaded } = useEnrichment(service);

    expect(ready.value).toBe(false);
    await ensureLoaded();
    expect(ready.value).toBe(true);
    expect(getEnrichment('agent')?.etymZh).toBe('做事的人');
  });

  it('加载失败静默，ready 仍置 true（避免界面卡在未就绪态）', async () => {
    const fetcher: EnrichFetcher = vi.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({}),
    }));
    const service = new EnrichmentService(fetcher);
    const { ready, ensureLoaded } = useEnrichment(service);

    await ensureLoaded();
    expect(ready.value).toBe(true);
  });

  it('已就绪时 ensureLoaded 不重复请求', async () => {
    const fetcher = okFetcher({});
    const service = new EnrichmentService(fetcher);
    await service.load();

    const { ready, ensureLoaded } = useEnrichment(service);
    expect(ready.value).toBe(true);
    await ensureLoaded();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
