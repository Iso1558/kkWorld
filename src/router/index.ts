import { createRouter, createWebHistory } from 'vue-router';
import type { RouteRecordRaw } from 'vue-router';
import { useDictionaryStore } from '@/stores/dictionary';

// 路由表：一期 5 页 + 二期 4 占位路由，全部懒加载
const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/HomeView.vue'),
    meta: { title: '今日带背' },
  },
  {
    path: '/complete',
    name: 'complete',
    component: () => import('@/views/CompleteView.vue'),
    meta: { title: '今日完成' },
  },
  {
    path: '/dictionary',
    name: 'dictionary',
    component: () => import('@/views/DictionaryView.vue'),
    meta: { title: '词根词典' },
  },
  {
    path: '/root/:rootId',
    name: 'root-detail',
    component: () => import('@/views/RootDetailView.vue'),
    props: true,
    meta: { title: '词根详情' },
  },
  {
    path: '/favorites',
    name: 'favorites',
    component: () => import('@/views/FavoritesView.vue'),
    meta: { title: '生词本' },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/views/SettingsView.vue'),
    meta: { title: '设置' },
  },

  // —— 二期预留（懒加载占位，页面为「建设中」）——
  {
    path: '/review',
    name: 'review',
    component: () => import('@/views/ReviewView.vue'),
    meta: { title: '复习' },
  },
  {
    path: '/quiz',
    name: 'quiz',
    component: () => import('@/views/QuizView.vue'),
    meta: { title: '自测' },
  },
  {
    path: '/flashcards',
    name: 'flashcards',
    component: () => import('@/views/FlashcardsView.vue'),
    meta: { title: '闪卡' },
  },
  {
    path: '/progress',
    name: 'progress',
    component: () => import('@/views/ProgressView.vue'),
    meta: { title: '学习进度' },
  },

  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior() {
    return { top: 0 };
  },
});

// 路由守卫：首次进入且词典未加载时触发加载（store 内部防重复请求）
router.beforeEach(async () => {
  const dict = useDictionaryStore();
  if (dict.status === 'idle') {
    await dict.load();
  }
});

// 导航后同步文档标题
router.afterEach((to) => {
  const title = typeof to.meta.title === 'string' ? to.meta.title : '';
  document.title = title ? `${title} · 词根词缀学习` : '词根词缀学习网站';
});

export default router;
