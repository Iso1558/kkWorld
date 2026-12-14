/**
 * 完成学习鼓励语（纯函数，无状态）。
 *
 * 供「完成今日学习」完成页随机抽取一句鼓励文案。
 * 本文件属于 services 层：不依赖 Vue/reactivity/组件/store。
 */

/** 内置鼓励语文案池（本地随机，无需联网） */
export const ENCOURAGEMENTS: readonly string[] = [
  '恭喜完成今日的学习任务，坚持就是胜利！',
  '今日份的词根已收入囊中，你离单词自由又近了一步。',
  '又啃下一批词根，大脑里的词汇树又长出新枝了。',
  '学完就忘是正常的，坚持复习，它们终会生根发芽。',
  '滴水穿石，不是力量大，而是功夫深。明天继续！',
  '今天的积累，是明天脱口而出的底气。',
  '完成了就是好样的，别忘了稍后回来复习哦。',
  '每一个词根都是一把钥匙，今天你又多拿了几把。',
  '积跬步以至千里，你正在成为更好的自己。',
  '给坚持打卡的你点个赞，明天我们继续并肩作战。',
];

/**
 * 从文案池随机抽取一句鼓励语。
 *
 * @param random 随机数生成器（可注入便于测试），默认 Math.random
 * @returns 随机一条鼓励语
 */
export function pickEncouragement(random: () => number = Math.random): string {
  const idx = Math.floor(random() * ENCOURAGEMENTS.length) % ENCOURAGEMENTS.length;
  return ENCOURAGEMENTS[idx];
}
