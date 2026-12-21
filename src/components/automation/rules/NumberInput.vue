<script setup lang="ts">
import { ref, watch } from 'vue';

// A number field that never hands out anything but a number within its bounds
const props = defineProps<{ label?: string; min?: number; max?: number; step?: number; unit?: string; hint?: string }>();
const model = defineModel<number>({ required: true });
const text = ref(String(model.value));

watch(model, (value) => {
  if (Number(text.value) !== value) text.value = String(value);
});

function parse(value: string): number | null {
  const number = Number(value);
  if (value.trim() === '' || !Number.isFinite(number)) return null;

  return Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, number));
}

function onInput(value: string): void {
  text.value = value;
  const number = parse(value);
  if (number !== null) model.value = number;
}
</script>

<template>
  <v-text-field
    :model-value="text"
    type="number"
    :label="label"
    :min="min"
    :max="max"
    :step="step ?? 'any'"
    :suffix="unit"
    :hint="hint"
    :persistent-hint="hint !== undefined"
    :hide-details="hint === undefined"
    density="compact"
    variant="outlined"
    class="number-input"
    @update:model-value="onInput"
    @blur="text = String(model)"
  />
</template>

<style scoped>
.number-input {
  min-width: 110px;
}
</style>
