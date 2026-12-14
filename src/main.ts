import { createApp } from 'vue';
import { createPinia } from 'pinia';

import App from './App.vue';
import router from './router';
import { storage } from './services/storageService';
import { cloud } from './services/cloudService';

// 全局样式：设计令牌 → reset/全局排版 → 工具类
import './assets/styles/tokens.css';
import './assets/styles/base.css';
import './assets/styles/utils.css';

/**
 * 处理微信扫码登录回调（必须在路由守卫之前运行）。
 *
 * 微信授权成功后 Relay 会带着 `?code=...&state=...&provider=wechat` 重定向回站点根，
 * 此时还没有会话，若路由守卫先跑会把用户弹回、丢掉一次性 code。所以要在挂载前
 * 无条件调用一次 handleWechatWebCallback：
 *   - 是微信回调 → 换会话，成功后清掉 URL 上的 code/state/provider；
 *   - 普通访问（无 code/state）→ 返回 { data: null, error: null }，照常启动。
 */
async function handleOAuthCallbackIfAny(): Promise<void> {
  const url = new URL(window.location.href);
  const hasCode = url.searchParams.has('code');
  const hasError = url.searchParams.has('error');
  if (!hasCode && !hasError) {
    return; // 普通访问，无回调参数
  }

  const provider = url.searchParams.get('provider');
  if (provider !== 'wechat') {
    return; // 非微信回调（未知 provider），不处理，照常启动
  }

  const { error } = await cloud.auth.handleWechatWebCallback(window.location.search);
  if (!error) {
    // 兑换成功，清掉一次性回调参数（保留业务 query/hash）
    for (const key of ['code', 'state', 'provider']) {
      url.searchParams.delete(key);
    }
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }
  // error 情况：交给 auth store 展示错误，不阻塞启动
}

async function bootstrap(): Promise<void> {
  // 先异步初始化存储（IndexedDB 载入数据），再处理微信回调、挂载应用，
  // 确保各 store 初始化时能同步读到已落盘的数据。
  await storage.init?.();
  await handleOAuthCallbackIfAny();

  const app = createApp(App);
  app.use(createPinia());
  app.use(router);
  app.mount('#app');
}

void bootstrap();
