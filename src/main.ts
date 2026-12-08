import { createApp } from 'vue';
import { createPinia } from 'pinia';

import App from './App.vue';
import router from './router';

// 全局样式：设计令牌 → reset/全局排版 → 工具类
import './assets/styles/tokens.css';
import './assets/styles/base.css';
import './assets/styles/utils.css';

const app = createApp(App);

app.use(createPinia());
app.use(router);

app.mount('#app');
