<script setup lang="ts">
import { computed, ref } from 'vue';

// A vertical level with a ceiling on it. Made for outputs where a slip of the finger must not
// send the level up: touching the bar never jumps to that spot, the level only follows the
// distance dragged from where it was. The ceiling is the part of the bar that cannot be reached;
// it is moved the same way, and only while "editingLimit" is on.
interface Props {
  label: string;
  value: number;
  limit: number;
  max: number;
  editingLimit?: boolean;
  disabled?: boolean;
  // Off for a level that has no ceiling of its own: "limit" is then just its maximum
  showLimit?: boolean;
  // What the number stands for, read out with the label
  unit?: string;
}

const props = withDefaults(defineProps<Props>(), { editingLimit: false, disabled: false, showLimit: true, unit: 'intensity' });

const emit = defineEmits<{
  'update:value': [value: number];
  'update:limit': [value: number];
}>();

const track = ref<HTMLElement | null>(null);
// While dragging, what the finger asks for is shown rather than what the device last reported
const dragged = ref<number | null>(null);
let drag: { pointerId: number; startY: number; startValue: number } | null = null;

const shownValue = computed(() => (!props.editingLimit && dragged.value !== null ? dragged.value : props.value));
const shownLimit = computed(() => (props.editingLimit && dragged.value !== null ? dragged.value : props.limit));
const percent = (value: number) => `${Math.max(0, Math.min(100, (value / props.max) * 100))}%`;
const ceiling = computed(() => (props.editingLimit ? props.max : props.limit));

function set(value: number): void {
  const clamped = Math.max(0, Math.min(ceiling.value, Math.round(value)));

  if (props.editingLimit) {
    emit('update:limit', clamped);
  } else {
    emit('update:value', clamped);
  }
}

function onPointerDown(event: PointerEvent): void {
  if (props.disabled || track.value === null) {
    return;
  }

  drag = { pointerId: event.pointerId, startY: event.clientY, startValue: props.editingLimit ? props.limit : props.value };
  track.value.setPointerCapture(event.pointerId);
}

// Also run when the finger lifts: a quick flick may report no move in between
function follow(event: PointerEvent): void {
  if (drag === null || drag.pointerId !== event.pointerId || track.value === null) {
    return;
  }

  const moved = ((drag.startY - event.clientY) / track.value.clientHeight) * props.max;
  const next = Math.max(0, Math.min(ceiling.value, Math.round(drag.startValue + moved)));

  if (next !== dragged.value) {
    dragged.value = next;
    set(next);
  }
}

function onPointerUp(event: PointerEvent): void {
  if (drag?.pointerId !== event.pointerId) {
    return;
  }

  if (event.type === 'pointerup') {
    follow(event);
  }

  drag = null;
  // The device answers within a moment: until then keep showing what was asked for
  window.setTimeout(() => {
    if (drag === null) {
      dragged.value = null;
    }
  }, 400);
}

function step(amount: number): void {
  if (!props.disabled) {
    set((props.editingLimit ? props.limit : props.value) + amount);
  }
}

const bigStep = 10;

function onKeydown(event: KeyboardEvent): void {
  const steps: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: bigStep, PageDown: -bigStep };
  const amount = steps[event.key];

  if (amount !== undefined) {
    event.preventDefault();
    step(amount);
  } else if (event.key === 'Home') {
    event.preventDefault();
    set(0);
  }
}
</script>

<template>
  <div class="level-bar" :class="{ 'level-bar--limit': editingLimit, 'level-bar--disabled': disabled }">
    <v-btn
      icon="mdi-plus"
      size="small"
      variant="tonal"
      :disabled="disabled || (editingLimit ? limit >= max : value >= limit)"
      :aria-label="`${label}: one more`"
      data-level-plus
      @click="step(1)"
    />
    <div
      ref="track"
      class="level-bar__track"
      role="slider"
      :tabindex="disabled ? -1 : 0"
      aria-orientation="vertical"
      :aria-label="editingLimit ? `${label} limit` : `${label} ${unit}`"
      :aria-valuemin="0"
      :aria-valuemax="ceiling"
      :aria-valuenow="editingLimit ? shownLimit : shownValue"
      data-level-track
      @pointerdown="onPointerDown"
      @pointermove="follow"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @keydown="onKeydown"
    >
      <div v-if="showLimit" class="level-bar__blocked" :style="{ height: `calc(100% - ${percent(shownLimit)})` }" />
      <div class="level-bar__fill" :style="{ height: percent(shownValue) }" />
      <div v-if="showLimit" class="level-bar__limit" :style="{ bottom: percent(shownLimit) }" data-level-limit>
        <span class="level-bar__limit-label">{{ shownLimit }}</span>
      </div>
    </div>
    <v-btn
      icon="mdi-minus"
      size="small"
      variant="tonal"
      :disabled="disabled || (editingLimit ? limit <= 0 : value <= 0)"
      :aria-label="`${label}: one less`"
      data-level-minus
      @click="step(-1)"
    />
    <div class="level-bar__caption">
      <div class="text-body-2 font-weight-medium">{{ label }}</div>
      <div class="text-h6" data-level-value>{{ shownValue }}</div>
      <div class="text-caption text-medium-emphasis">{{ Math.round((shownValue / max) * 100) }}%</div>
    </div>
  </div>
</template>

<style scoped>
.level-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  flex: 1 1 0;
  min-width: 0;
}

.level-bar__track {
  position: relative;
  width: 100%;
  max-width: 64px;
  height: 220px;
  border-radius: 12px;
  overflow: hidden;
  background: rgba(var(--v-theme-on-surface), 0.08);
  cursor: ns-resize;
  /* The page must not scroll while a level is being dragged */
  touch-action: none;
  user-select: none;
  outline-offset: 2px;
}

.level-bar__track:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
}

.level-bar__fill {
  position: absolute;
  inset: auto 0 0 0;
  background: rgb(var(--v-theme-primary));
  transition: height 80ms linear;
}

/* What the limit keeps out of reach */
.level-bar__blocked {
  position: absolute;
  inset: 0 0 auto 0;
  background: repeating-linear-gradient(
    -45deg,
    rgba(var(--v-theme-on-surface), 0.14) 0 4px,
    transparent 4px 8px
  );
}

.level-bar__limit {
  position: absolute;
  left: 0;
  right: 0;
  height: 0;
  border-top: 2px solid rgb(var(--v-theme-warning));
}

.level-bar__limit-label {
  position: absolute;
  right: 4px;
  top: 2px;
  font-size: 10px;
  line-height: 1;
  color: rgb(var(--v-theme-warning));
}

.level-bar--limit .level-bar__fill {
  opacity: 0.35;
}

.level-bar--limit .level-bar__limit {
  border-top-width: 4px;
}

.level-bar--disabled .level-bar__track {
  cursor: default;
  opacity: 0.6;
}

.level-bar__caption {
  text-align: center;
  line-height: 1.2;
}
</style>
