<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router';
import { useResponsive } from '@/composables/useResponsive';
import ThemeToggle from '@/components/common/ThemeToggle.vue';
import AppToast from '@/components/common/AppToast.vue';

const { isMobile } = useResponsive();

const navItems: { to: string; label: string }[] = [
  { to: '/', label: '首页' },
  { to: '/dictionary', label: '词根词典' },
  { to: '/quiz', label: '自测' },
  { to: '/flashcards', label: '闪卡' },
  { to: '/favorites', label: '生词本' },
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
          </RouterLink>
        </nav>
        <ThemeToggle />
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
