<script setup lang="ts">
// A labelled slider with − and + on its sides for fine steps, as on the e-stim cards
interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  disabled?: boolean;
  // Shown in place of the value, to say why the slider is disabled for instance
  note?: string;
}

const props = withDefaults(defineProps<Props>(), { unit: '', disabled: false, note: '' });
const emit = defineEmits<{ 'update:value': [value: number] }>();

function set(value: number): void {
  const clamped = Math.max(props.min, Math.min(props.max, Math.round(value)));

  if (clamped !== props.value) {
    emit('update:value', clamped);
  }
}
</script>

<template>
  <div>
    <div class="text-body-2">
      {{ label }}
      <span class="text-medium-emphasis">({{ note !== '' ? note : `${value}${unit === '' ? '' : ` ${unit}`}` }})</span>
    </div>
    <v-slider
      :model-value="value"
      :min="min"
      :max="max"
      :step="1"
      color="primary"
      density="compact"
      hide-details
      :disabled="disabled"
      :aria-label="label"
      @update:model-value="set"
    >
      <template #prepend>
        <v-btn icon="mdi-minus" size="x-small" variant="text" :disabled="disabled || value <= min" :aria-label="`${label}: one less`" @click="set(value - 1)" />
      </template>
      <template #append>
        <v-btn icon="mdi-plus" size="x-small" variant="text" :disabled="disabled || value >= max" :aria-label="`${label}: one more`" @click="set(value + 1)" />
      </template>
    </v-slider>
  </div>
</template>
