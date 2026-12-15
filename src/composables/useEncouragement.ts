/**
 * 完成学习鼓励语（composables 层）。
 *
 * 把「随机抽取一句并固定」的行为收敛到 composable，组件不直接依赖
 * encouragementService，保持分层不可逆。
 */
import { ref } from 'vue';
import { pickEncouragement } from '@/services/encouragementService';

export function useEncouragement() {
  /** 本次访问内固定的鼓励语（setup 时随机抽取一次，不随渲染跳变） */
  const encouragement = ref(pickEncouragement());

  return { encouragement };
}
