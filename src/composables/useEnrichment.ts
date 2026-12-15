/**
 * 有道增强数据（composables 层）。
 *
 * 连接 enrichmentService 与组件：持有就绪态、确保数据加载、暴露查询。
 * 组件（views/components）不直接依赖 service，保持 views → composables → services
 * 分层不可逆（宪法铁律 2）。
 */
import { ref } from 'vue';
import { enrichmentService, type EnrichmentService } from '@/services/enrichmentService';
import type { WordEnrichment } from '@/types/dictionary';

export function useEnrichment(service: EnrichmentService = enrichmentService) {
  /** 增强数据是否已就绪（加载失败也置 true，避免界面卡在未就绪态） */
  const ready = ref(service.isReady());

  /**
   * 确保数据加载完成（幂等）。
   * 失败静默：调用方不因增强数据失败而阻断主流程，背面仍用 PDF 字段兜底。
   */
  async function ensureLoaded(): Promise<void> {
    if (ready.value) {
      return;
    }
    try {
      await service.load();
    } catch {
      // 静默降级
    } finally {
      ready.value = true;
    }
  }

  /** 按单词文本查增强数据（未命中返回 undefined） */
  function getEnrichment(word: string): WordEnrichment | undefined {
    return service.getEnrichment(word);
  }

  return { ready, ensureLoaded, getEnrichment };
}
