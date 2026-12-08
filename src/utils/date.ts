/**
 * 本地时区日期工具（无状态纯函数）。
 */

/**
 * 返回本地时区 YYYY-MM-DD。
 *
 * 做成可注入 Date 的纯函数，便于测试固定日期与跨天逻辑。
 *
 * @param date 目标日期，默认当前时间
 * @returns 本地时区日期字符串，形如 `2026-01-08`
 */
export function todayStr(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
