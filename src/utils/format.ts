/**
 * 展示格式化（无状态纯函数）。
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** 超过该天数后，收藏时间回退为绝对日期 */
const DATE_FALLBACK_DAYS = 30;

/**
 * 词根变体拼接：多个变体用 " / " 连接，空数组返回空字符串。
 *
 * @param variants 词根变体列表
 */
export function joinVariants(variants: string[]): string {
  return variants.join(' / ');
}

/**
 * 单词数展示：返回形如 `12 词`，非法值（NaN/Infinity）与负数归零，小数向下取整。
 *
 * @param count 单词数量
 */
export function formatWordCount(count: number): string {
  const normalized = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return `${normalized} 词`;
}

/**
 * 收藏时间格式化：返回相对时间（刚刚 / N 分钟前 / N 小时前 / N 天前），
 * 超过 30 天回退为本地日期 YYYY-MM-DD。
 *
 * @param timestamp 收藏时间戳（毫秒）
 * @param now 当前时间戳，默认 Date.now()，便于测试固定时间
 */
export function formatFavoriteTime(timestamp: number, now: number = Date.now()): string {
  const diff = now - timestamp;
  if (diff < MINUTE_MS) {
    return '刚刚';
  }
  if (diff < HOUR_MS) {
    return `${Math.floor(diff / MINUTE_MS)} 分钟前`;
  }
  if (diff < DAY_MS) {
    return `${Math.floor(diff / HOUR_MS)} 小时前`;
  }
  if (diff < DATE_FALLBACK_DAYS * DAY_MS) {
    return `${Math.floor(diff / DAY_MS)} 天前`;
  }
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
