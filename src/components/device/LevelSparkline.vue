<script setup lang="ts">
import { computed } from 'vue';

// A small picture of a pattern: one bar per value (0-100)
const props = withDefaults(defineProps<{ levels: number[]; width?: number; height?: number }>(), { width: 96, height: 18 });

const bars = computed(() => {
  const step = props.width / Math.max(1, props.levels.length);

  return props.levels.map((level, index) => {
    const height = Math.max(1, (Math.max(0, Math.min(100, level)) / 100) * props.height);

    return { x: index * step, y: props.height - height, width: Math.max(0.5, step - 0.4), height, silent: level <= 0 };
  });
});
</script>

<template>
  <svg :viewBox="`0 0 ${width} ${height}`" :width="width" :height="height" aria-hidden="true" class="sparkline">
    <rect
      v-for="(bar, index) in bars"
      :key="index"
      :x="bar.x"
      :y="bar.y"
      :width="bar.width"
      :height="bar.height"
      :class="bar.silent ? 'sparkline__bar--silent' : 'sparkline__bar'"
    />
  </svg>
</template>

<style scoped>
.sparkline {
  display: block;
  flex: 0 0 auto;
}

.sparkline__bar {
  fill: rgb(var(--v-theme-primary));
}

.sparkline__bar--silent {
  fill: rgba(var(--v-theme-on-surface), 0.3);
}
</style>
