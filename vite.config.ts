import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// Vite 构建配置：base 路径 / 路径别名 / 分包 / Vitest 测试环境
export default defineConfig(({ mode }) => {
  // 从 .env 文件读取 BASE_PATH（部署子路径时注入，如 GitHub Pages 的 /kkWorld/）
  const env = loadEnv(mode, process.cwd(), '');
  const base = env.BASE_PATH || '/';

  return {
    plugins: [vue()],
    // 部署子路径时由 .env.production 注入 BASE_PATH，默认根路径
    base,
    // dev server 监听部署工具注入的 PORT（默认 3000），绑定 0.0.0.0 供反向代理访问
    server: {
      host: '0.0.0.0',
      port: Number(process.env.PORT) || 3000,
      allowedHosts: true,
    },
    // preview server 同样读取 PORT（供 vite preview 场景）
    preview: {
      host: '0.0.0.0',
      port: Number(process.env.PORT) || 3000,
      allowedHosts: true,
    },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // vue/router/pinia 拆为独立 vendor chunk；图表库二期单独 chunk
          vendor: ['vue', 'vue-router', 'pinia'],
        },
      },
    },
  },
    test: {
      environment: 'node',
      include: ['src/**/*.{test,spec}.ts'],
      // T01 尚无测试用例，避免空测试集报错；T02 起补充 services/utils 单元测试
      passWithNoTests: true,
    },
  };
});
