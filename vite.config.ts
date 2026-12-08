import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

// Vite 构建配置：base 路径 / 路径别名 / 分包 / Vitest 测试环境
export default defineConfig({
  plugins: [vue()],
  // 部署子路径时由 .env.production 注入 BASE_PATH，默认根路径
  base: process.env.BASE_PATH ?? '/',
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
});
