/**
 * 云端同步层（services 层，无 Vue/reactivity 依赖）。
 *
 * 把本地 IndexedDB 里的 `raa:*` 数据打包成「快照」，在登录后与云端
 * `learning_progress` 表双向同步。
 *
 * 策略：单行快照 + last-write-wins（updated_at 时间戳比较）。本地 IndexedDB
 * 始终作为缓存（离线可用），联网登录后：
 *   - 启动时「拉取合并」：云端比本地新 → 用云端覆盖本地；
 *   - 本地改动后「写时同步」：本地最新 → 上传覆盖云端。
 *
 * 数据键：settings / favorites / dailyPlan / review / quiz 全部同步（用户选择
 * 「全部数据」跨设备一致）。
 */
import { cloud } from '@/services/cloudService';
import { storage } from '@/services/storageService';

/** 需要跨设备同步的本地数据键（与 useDataReset.LOCAL_DATA_KEYS 保持一致） */
export const SYNC_KEYS: readonly string[] = [
  'raa:settings',
  'raa:favorites',
  'raa:dailyPlan',
  'raa:review',
  'raa:quiz',
];

/** 云端进度快照（learning_progress 表的 payload 形状） */
export interface ProgressSnapshot {
  /** 本地数据键 -> 值（序列化前的原始对象） */
  data: Record<string, unknown>;
  /** 快照写入时间戳（毫秒，last-write-wins 比较依据） */
  updatedAt: number;
}

const TABLE = 'learning_progress';

/** 读取当前本地全部同步键的数据，打包成快照（不含时间戳，时间戳在写入时定） */
function collectLocalSnapshot(): ProgressSnapshot {
  const data: Record<string, unknown> = {};
  for (const key of SYNC_KEYS) {
    data[key] = storage.get(key, null);
  }
  return { data, updatedAt: Date.now() };
}

/** 用云端快照覆盖本地数据（逐键写回 storage） */
function applySnapshot(snapshot: ProgressSnapshot): void {
  for (const key of SYNC_KEYS) {
    const value = snapshot.data[key];
    if (value === undefined || value === null) {
      storage.remove(key);
    } else {
      storage.set(key, value);
    }
  }
}

/** 检查当前是否有已登录会话 */
export async function isSignedIn(): Promise<boolean> {
  const { data: session, error } = await cloud.auth.getSession();
  if (error || !session) {
    return false;
  }
  return true;
}

/**
 * 登录后 / 启动时「拉取合并」：从云端取当前用户快照。
 *
 * - 云端无记录：返回 null（首次登录，调用方随后上传本地快照）；
 * - 云端有记录且比本地新：覆盖本地，返回云端快照；
 * - 云端有记录但不比本地新：保留本地（本地更新），返回 null 表示无需应用。
 *
 * @param localUpdatedAt 本地最近一次写入时间戳（用于比较）
 */
export async function pullSnapshot(localUpdatedAt: number): Promise<ProgressSnapshot | null> {
  const { data: rows, error } = await cloud.database
    .from(TABLE)
    .select('payload, updated_at')
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!rows) {
    return null; // 云端无记录
  }

  const remoteUpdatedAt = new Date(rows.updated_at as string).getTime();
  const payload = rows.payload as { data: Record<string, unknown> };

  if (remoteUpdatedAt > localUpdatedAt) {
    const snapshot: ProgressSnapshot = { data: payload.data, updatedAt: remoteUpdatedAt };
    applySnapshot(snapshot);
    return snapshot;
  }
  return null; // 本地更新，无需覆盖
}

/**
 * 写时同步：把当前本地快照上传到云端（last-write-wins，本地是最新）。
 *
 * 云端已有记录则更新，无记录则插入。owner_id 由 DEFAULT auth.uid() 服务端填充，
 * 前端不传。
 */
export async function pushSnapshot(): Promise<void> {
  const snapshot = collectLocalSnapshot();

  // 先查是否已有记录（决定 insert 还是 update）
  const { data: existing } = await cloud.database
    .from(TABLE)
    .select('id')
    .maybeSingle();

  if (!existing) {
    const { error } = await cloud.database.from(TABLE).insert({
      payload: snapshot.data,
      updated_at: new Date(snapshot.updatedAt).toISOString(),
    });
    if (error) {
      throw error;
    }
  } else {
    const { error } = await cloud.database
      .from(TABLE)
      .update({
        payload: snapshot.data,
        updated_at: new Date(snapshot.updatedAt).toISOString(),
      })
      .eq('id', existing.id as number);
    if (error) {
      throw error;
    }
  }
}

/**
 * 登录后的完整同步：先拉取合并，再决定是否上传。
 *
 * 若云端无记录（首次），上传本地快照；若云端有记录且比本地新，本地已被覆盖，
 * 无需上传；否则（本地更新）上传本地。
 */
export async function syncOnLogin(): Promise<void> {
  const local = collectLocalSnapshot();
  const remote = await pullSnapshot(local.updatedAt);
  if (remote === null) {
    // 云端无记录，或本地更新 —— 上传本地（覆盖云端旧记录或新建）
    await pushSnapshot();
  }
  // remote 非 null：云端更新，本地已应用，无需上传
}
