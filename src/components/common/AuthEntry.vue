<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useAuthStore } from '@/stores/auth';
import { useToast } from '@/composables/useToast';

const auth = useAuthStore();
const toast = useToast();

const menuOpen = ref(false);

const user = computed(() => auth.session?.user ?? null);
const displayName = computed(() => user.value?.name || '微信用户');

onMounted(() => {
  auth.init();
});

/** 登录：发起微信扫码，登录成功后（回调回来）触发同步 */
async function handleSignIn(): Promise<void> {
  await auth.signInWithWechat();
  if (auth.error) {
    toast.show(auth.error, 'error');
  }
  // 注：真正登录成功发生在微信回调后（页面重载），此处只发起跳转。
  // 同步由回调回来后的「启动同步」逻辑触发（见 main.ts + App 启动钩子）。
}

async function handleSignOut(): Promise<void> {
  menuOpen.value = false;
  await auth.signOut();
  toast.show('已退出登录', 'info');
}

function toggleMenu(): void {
  menuOpen.value = !menuOpen.value;
}
</script>

<template>
  <div class="auth-entry">
    <button
      v-if="!user"
      type="button"
      class="auth-entry__login"
      :disabled="auth.busy"
      @click="handleSignIn"
    >
      {{ auth.busy ? '跳转中…' : '微信登录' }}
    </button>

    <div v-else class="auth-entry__user" @click="toggleMenu">
      <span class="auth-entry__avatar">{{ displayName.slice(0, 1) }}</span>
      <span class="auth-entry__name">{{ displayName }}</span>
      <div v-if="menuOpen" class="auth-entry__menu" @click.stop>
        <button type="button" class="auth-entry__menu-item" @click="handleSignOut">
          退出登录
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.auth-entry {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.auth-entry__login {
  min-height: 36px;
  padding: 6px 16px;
  border-radius: var(--radius);
  font-size: 0.85rem;
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
  transition: filter 0.2s ease;
}

.auth-entry__login:hover:not(:disabled) {
  filter: brightness(1.06);
}

.auth-entry__login:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.auth-entry__user {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.auth-entry__user:hover {
  background: var(--bg-hover);
}

.auth-entry__avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  font-size: 0.85rem;
  font-weight: 700;
  color: #0f2a24;
  background: var(--accent);
}

.auth-entry__name {
  font-size: 0.85rem;
  color: var(--text);
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.auth-entry__menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 60;
  min-width: 120px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
  box-shadow: var(--shadow);
}

.auth-entry__menu-item {
  width: 100%;
  min-height: 36px;
  padding: 6px 12px;
  border-radius: var(--radius);
  font-size: 0.85rem;
  color: var(--danger);
  text-align: left;
  transition: background-color 0.2s ease;
}

.auth-entry__menu-item:hover {
  background: var(--bg-hover);
}
</style>
