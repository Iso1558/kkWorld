<script setup lang="ts">
defineProps<{ rootId: string }>();
</script>

<template>
  <div class="container stack">
    <h1 class="serif-title">词根详情</h1>
    <p class="text-dim">{{ rootId }}</p>
  </div>
</template>
