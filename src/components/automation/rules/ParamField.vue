<script setup lang="ts">
import { computed } from 'vue';
import type { ActionParam, NumberSource, ParamValue } from '@/automation/rules/model';
import NumberSourceField from './NumberSourceField.vue';

// The form field of one setting of an action, from what the device declares about it
const props = defineProps<{ param: ActionParam }>();
const model = defineModel<ParamValue>({ required: true });

const options = computed(() => (props.param.options ?? []).map(({ value, label }) => ({ value, title: label })));
const number = computed<NumberSource>({
  get: () => (typeof model.value === 'object' || typeof model.value === 'number' ? model.value : Number(model.value) || 0),
  set: (value) => { model.value = value; },
});

// Devices take colours as "red,green,blue", the browser's picker as "#rrggbb"
const color = computed({
  get: () => `#${String(model.value).split(',').map((part) => (Number(part) || 0).toString(16).padStart(2, '0')).join('')}`,
  set: (hex: string) => { model.value = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(','); },
});
</script>

<template>
  <NumberSourceField
    v-if="param.type === 'number'"
    v-model="number"
    :label="param.label"
    :min="param.min"
    :max="param.max"
    :step="param.step"
    :unit="param.unit"
    :help="param.help"
  />
  <v-select
    v-else-if="param.type === 'choice'"
    v-model="model"
    :items="options"
    :label="param.label"
    :hint="param.help"
    :persistent-hint="param.help !== undefined"
    :hide-details="param.help === undefined"
    density="compact"
    variant="outlined"
  />
  <v-switch
    v-else-if="param.type === 'boolean'"
    v-model="model"
    :label="`${param.label}: ${model ? 'yes' : 'no'}`"
    color="primary"
    density="compact"
    hide-details
  />
  <label v-else-if="param.type === 'color'" class="d-flex align-center ga-3">
    {{ param.label }}
    <input v-model="color" type="color" class="color" />
  </label>
  <v-text-field
    v-else
    :model-value="String(model)"
    :label="param.label"
    :hint="param.help"
    :persistent-hint="param.help !== undefined"
    :hide-details="param.help === undefined"
    density="compact"
    variant="outlined"
    @update:model-value="model = $event"
  />
</template>

<style scoped>
.color {
  width: 64px;
  height: 36px;
  cursor: pointer;
}
</style>
