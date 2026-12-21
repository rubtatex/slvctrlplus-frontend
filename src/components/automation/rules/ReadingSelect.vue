<script setup lang="ts">
import { computed } from 'vue';
import { useAutomationDevicesStore } from '@/stores/automationDevices';
import type { Reading } from '@/automation/rules/model';
import DeviceSelect from './DeviceSelect.vue';

// Picks a reading of a device. "picked" tells what it is, for what depends on its type.
const props = defineProps<{ numbersOnly?: boolean }>();
const device = defineModel<string>('device', { required: true });
const attribute = defineModel<string>('attribute', { required: true });
const emit = defineEmits<{ picked: [reading: Reading] }>();
const store = useAutomationDevicesStore();

const readings = computed(() => (store.find(device.value)?.readings ?? [])
  .filter((reading) => !props.numbersOnly || reading.type === 'number'));
const items = computed(() => {
  const list = readings.value.map(({ name, label }) => ({ value: name, title: label }));

  // Kept even when the device does not have it right now
  return attribute.value === '' || list.some(({ value }) => value === attribute.value)
    ? list
    : [...list, { value: attribute.value, title: attribute.value }];
});

function pickAttribute(name: string): void {
  attribute.value = name;
  const reading = readings.value.find((candidate) => candidate.name === name);
  if (reading) emit('picked', reading);
}

function pickDevice(id: string): void {
  if (id === device.value) return;
  device.value = id;
  const list = (store.find(id)?.readings ?? []).filter((reading) => !props.numbersOnly || reading.type === 'number');
  // The same reading on another device of the same kind is most likely what is meant
  const next = list.find(({ name }) => name === attribute.value) ?? (list.length === 1 ? list[0] : undefined);

  if (next?.name !== attribute.value) {
    attribute.value = next?.name ?? '';
    if (next) emit('picked', next);
  }
}
</script>

<template>
  <DeviceSelect :model-value="device" offers="readings" @update:model-value="pickDevice" />
  <v-select
    :model-value="attribute || null"
    :items="items"
    label="Reading"
    density="compact"
    variant="outlined"
    :error="attribute === ''"
    :disabled="device === ''"
    hide-details
    @update:model-value="pickAttribute($event ?? '')"
  />
</template>
