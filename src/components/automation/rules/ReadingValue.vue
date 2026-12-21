<script setup lang="ts">
import { computed } from 'vue';
import type { Reading, Scalar } from '@/automation/rules/model';
import NumberInput from './NumberInput.vue';

// What a reading is compared to, in the form its type calls for
const props = defineProps<{ reading?: Reading }>();
const model = defineModel<Scalar>({ required: true });

const options = computed(() => (props.reading?.type === 'boolean'
  ? [{ value: true, title: 'yes' }, { value: false, title: 'no' }]
  : (props.reading?.options ?? []).map(({ value, label }) => ({ value, title: label }))));
const isNumber = computed(() => props.reading?.type === 'number' || (!props.reading && typeof model.value === 'number'));
</script>

<template>
  <NumberInput
    v-if="isNumber"
    :model-value="Number(model)"
    label="Value"
    :unit="reading?.unit"
    @update:model-value="model = $event"
  />
  <v-select
    v-else-if="options.length > 0"
    v-model="model"
    :items="options"
    label="Value"
    density="compact"
    variant="outlined"
    hide-details
  />
  <v-text-field
    v-else
    :model-value="String(model)"
    label="Value"
    density="compact"
    variant="outlined"
    :error="model === ''"
    hide-details
    @update:model-value="model = $event"
  />
</template>
