import { createApp } from 'vue';
import { createPinia } from 'pinia';

import App from './App.vue';
import router from './router';
import { storage } from './services/storageService';

// 全局样式：设计令牌 → reset/全局排版 → 工具类
import './assets/styles/tokens.css';
import './assets/styles/base.css';
import './assets/styles/utils.css';

async function bootstrap(): Promise<void> {
  // 先异步初始化存储（IndexedDB 载入数据），再挂载应用，
  // 确保各 store 初始化时能同步读到已落盘的数据。
  await storage.init?.();

  const app = createApp(App);
  app.use(createPinia());
  app.use(router);
  app.mount('#app');
}

void bootstrap();
