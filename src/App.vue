<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue';
import { RouterLink, RouterView } from 'vue-router';
import { useResponsive } from '@/composables/useResponsive';
import { useReviewStore } from '@/stores/review';
import { useAuthStore } from '@/stores/auth';
import ThemeToggle from '@/components/common/ThemeToggle.vue';
import AppToast from '@/components/common/AppToast.vue';
import AuthEntry from '@/components/common/AuthEntry.vue';

const { isMobile } = useResponsive();
const review = useReviewStore();
const auth = useAuthStore();

/** 到期复习词根数量（导航角标） */
const dueCount = computed(() => review.dueCount(Date.now()));

// 启动时初始化登录态；登录成功（含微信回调回来后的刷新）后触发一次云端同步。
// 同步节流：用 session 引用变化判断是否「刚登录」，避免每次进入都重复同步。
let lastSyncedSession: string | null = null;
onMounted(() => {
  auth.init();
  // 会话就绪（异步）后同步一次
  const checkSync = () => {
    if (!auth.ready) {
      return;
    }
    const sid = auth.session ? String(auth.session.accessToken) : null;
    if (sid && sid !== lastSyncedSession) {
      lastSyncedSession = sid;
      void auth.syncAfterLogin();
    }
  };
  const stopWatch = watch(
    () => auth.ready,
    (ready) => {
      if (ready) {
        checkSync();
      }
    },
  );
  // 初次也可能已 ready
  checkSync();
  onUnmounted(stopWatch);
});

const navItems: { to: string; label: string }[] = [
  { to: '/', label: '首页' },
  { to: '/dictionary', label: '词根词典' },
  { to: '/review', label: '复习' },
  { to: '/quiz', label: '自测' },
  { to: '/flashcards', label: '闪卡' },
  { to: '/favorites', label: '生词本' },
  { to: '/progress', label: '进度' },
  { to: '/settings', label: '设置' },
];
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div class="container app-header-inner">
        <RouterLink to="/" class="brand">词根词缀</RouterLink>
        <nav v-if="!isMobile" class="app-nav" aria-label="全局导航">
          <RouterLink v-for="item in navItems" :key="item.to" :to="item.to" class="nav-link">
            {{ item.label }}
            <span v-if="item.to === '/review' && dueCount > 0" class="nav-badge">{{ dueCount }}</span>
          </RouterLink>
        </nav>
        <div class="app-header__actions">
          <AuthEntry />
          <ThemeToggle />
        </div>
      </div>
    </header>

    <main class="app-main">
      <RouterView />
    </main>

    <nav v-if="isMobile" class="app-tabbar" aria-label="移动端导航">
      <RouterLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="tabbar-link"
      >
        {{ item.label }}
        <span v-if="item.to === '/review' && dueCount > 0" class="nav-badge">{{ dueCount }}</span>
      </RouterLink>
    </nav>

    <AppToast />
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-header {
  border-bottom: 1px solid var(--border);
  background: var(--bg-elev);
}

.app-header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 56px;
}

.app-header__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.brand {
  font-family: var(--font-serif-title);
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--accent);
}

.app-nav {
  display: flex;
  align-items: center;
  gap: 4px;
}

.nav-link {
  padding: 8px 12px;
  border-radius: var(--radius);
  color: var(--text-dim);
  font-size: 0.9rem;
  transition:
    color 0.2s ease,
    background-color 0.2s ease;
}

.nav-link:hover {
  color: var(--text);
  background: var(--bg-hover);
}

.nav-link.router-link-active {
  color: var(--accent);
}

.nav-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin-left: 4px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
  vertical-align: middle;
}

.app-main {
  flex: 1;
}

.app-tabbar {
  display: none;
}

@media (max-width: 767px) {
  .app-tabbar {
    display: flex;
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 50;
    height: 60px;
    background: var(--bg-elev);
    border-top: 1px solid var(--border);
  }

  .tabbar-link {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.8rem;
    color: var(--text-dim);
    transition: color 0.2s ease;
  }

  .tabbar-link.router-link-active {
    color: var(--accent);
    font-weight: 700;
  }

  .app-main {
    padding-bottom: 60px;
  }
}
</style>
