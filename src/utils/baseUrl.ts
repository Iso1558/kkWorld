/**
 * 部署基路径工具。
 *
 * 项目通过 `import.meta.env.BASE_URL` 感知部署子路径（如 GitHub Pages 的 /kkWorld/），
 * 静态资源（JS/CSS）由 Vite 构建时自动加前缀，但代码里手动 fetch 的数据文件
 * （/data/*.json）和音频（/audio/*.mp3）是运行时拼的绝对路径，不会自动加前缀。
 * 故此处统一基于 BASE_URL 拼接，避免部署到子路径时 404。
 */

/** 部署基路径（如 '/' 或 '/kkWorld/'，Vite 保证以 / 开头、以 / 结尾） */
export const BASE_URL = import.meta.env.BASE_URL;

/** 拼接基路径下的相对资源路径（自动处理多余斜杠） */
export function withBase(path: string): string {
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${BASE_URL}${cleanPath}`;
}

/** 数据文件路径（public/data/*.json） */
export function dataUrl(file: string): string {
  return withBase(`data/${file}`);
}

/** 音频文件路径（public/audio/*.mp3） */
export function audioUrl(file: string): string {
  return withBase(`audio/${file}`);
}
