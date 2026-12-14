/**
 * 云服务客户端单例（架构：services 层，只做初始化与封装，不依赖 Vue/store）。
 *
 * 初始化一次，auth/database 模块共享同一 client。业务层通过 `cloud.auth` /
 * `cloud.database` 调用，不直接接触 SDK 底层。
 */
import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk';
import { CLOUD_CONFIG } from '@/config/cloud';

/** 云数据库表结构（learning_progress，供 database 泛型做类型推导） */
export interface CloudDatabase {
  learning_progress: {
    Row: {
      id: number;
      owner_id: string;
      payload: { data: Record<string, unknown> };
      updated_at: string;
    };
    Insert: {
      payload: { data: Record<string, unknown> };
      updated_at?: string;
    };
    Update: {
      payload?: { data: Record<string, unknown> };
      updated_at?: string;
    };
  };
}

export const cloud = createWorkBuddyCloud<CloudDatabase>({
  endpoint: CLOUD_CONFIG.endpoint,
  oauthRelayBaseUrl: CLOUD_CONFIG.oauthRelayBaseUrl,
  publishableKey: CLOUD_CONFIG.publishableKey,
});
