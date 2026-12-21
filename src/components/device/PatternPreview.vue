<script setup lang="ts">
import { computed } from 'vue';

// A small picture of a pulse pattern: one bar per 0.1 s step, as tall as the step is strong.
// With "playing", a marker runs over it at the real speed of the pattern.
const props = withDefaults(defineProps<{ name: string; playing?: boolean }>(), { playing: false });

const WAVE_STEPS = 20;
const RAMP_STEPS = 30;

// The same shapes as the DG-LAB integration plays (its src/patterns.js)
const SHAPES: Record<string, number[]> = {
  'No pattern': new Array<number>(12).fill(100),
  Breathing: [0, 20, 40, 60, 80, 100, 100, 100, 0, 0, 0, 0],
  Tide: [0, 16, 33, 50, 66, 83, 100, 92, 84, 76, 68, 0, 16, 33, 50, 66, 83, 100, 92, 84, 76, 68, 0],
  Pulse: [100, 100, 100, 100, 100, 0, 0, 0, 0, 0],
  Wave: Array.from({ length: WAVE_STEPS }, (_, i) => Math.round(60 - 40 * Math.cos((2 * Math.PI * i) / WAVE_STEPS))),
  Ramp: [
    ...Array.from({ length: RAMP_STEPS }, (_, i) => Math.round(((i + 1) / RAMP_STEPS) * 100)),
    ...new Array<number>(10).fill(0),
  ],
};

const WIDTH = 64;
const HEIGHT = 20;
const STEP_SECONDS = 0.1;

const levels = computed(() => SHAPES[props.name] ?? null);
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
const animated = computed(() => props.playing && props.name !== 'No pattern' && levels.value !== null);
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
    :data-pattern-preview="name"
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
