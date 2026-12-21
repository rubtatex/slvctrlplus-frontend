<script setup lang="ts">
import { computed } from 'vue';

// A small picture of a pulse pattern: one bar per 0.1 s step, as tall as the step is strong.
// With "playing", a marker runs over it at the real speed of the pattern.
const props = withDefaults(defineProps<{ levels: number[]; playing?: boolean }>(), { playing: false });

const WIDTH = 64;
const HEIGHT = 20;
const STEP_SECONDS = 0.1;

const levels = computed(() => (props.levels.length > 0 ? props.levels.map((level) => Math.max(0, Math.min(100, level))) : null));
const bars = computed(() => {
  const shape = levels.value ?? [];
  const step = WIDTH / shape.length;

  return shape.map((level, index) => {
    // A silent step still leaves a trace, so the rhythm stays readable
    const height = Math.max(1, (level / 100) * HEIGHT);

    return { x: index * step, y: HEIGHT - height, width: Math.max(0.5, step - 0.6), height, silent: level === 0 };
  });
});
// A steady pulse has nothing to run over
const animated = computed(() => props.playing && levels.value !== null && levels.value.some((level) => level !== levels.value![0]));
const duration = computed(() => `${(levels.value?.length ?? 1) * STEP_SECONDS}s`);
</script>

<template>
  <svg
    v-if="levels !== null"
    class="pattern-preview"
    :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
    :width="WIDTH"
    :height="HEIGHT"
    aria-hidden="true"
    data-pattern-preview
  >
    <rect
      v-for="(bar, index) in bars"
      :key="index"
      :x="bar.x"
      :y="bar.y"
      :width="bar.width"
      :height="bar.height"
      :class="{ 'pattern-preview__bar--silent': bar.silent }"
      class="pattern-preview__bar"
    />
    <rect
      v-if="animated"
      class="pattern-preview__marker"
      x="0"
      y="0"
      width="1.5"
      :height="HEIGHT"
      :style="{ animationDuration: duration }"
    />
  </svg>
</template>

<style scoped>
.pattern-preview {
  flex: 0 0 auto;
  overflow: visible;
}

.pattern-preview__bar {
  fill: rgb(var(--v-theme-primary));
}

.pattern-preview__bar--silent {
  fill: rgba(var(--v-theme-on-surface), 0.3);
}

.pattern-preview__marker {
  fill: rgb(var(--v-theme-on-surface));
  animation: pattern-preview-run linear infinite;
}

@keyframes pattern-preview-run {
  from { transform: translateX(0); }
  to { transform: translateX(64px); }
}

@media (prefers-reduced-motion: reduce) {
  .pattern-preview__marker {
    display: none;
  }
}
</style>
