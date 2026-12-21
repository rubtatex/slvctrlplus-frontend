<script setup lang="ts">
import { computed, inject } from 'vue';
import { useAutomationDevicesStore } from '@/stores/automationDevices';
import type { AutomationDevice } from '@/automation/rules/model';
import { savedNamesKey } from './context';

const props = defineProps<{ offers?: 'readings' | 'actions' | 'events' }>();
const model = defineModel<string>({ required: true });
const store = useAutomationDevicesStore();
const savedNames = inject(savedNamesKey, () => ({} as Record<string, { name: string }>));

const items = computed(() => {
  const useful = (device: AutomationDevice) => props.offers === undefined || device[props.offers].length > 0;
  const list = store.connected.filter(useful).map((device) => ({ value: device.id, title: device.name, off: false }));

  for (const device of Object.values(store.seen)) {
    if (!store.isConnected(device.id) && useful(device)) {
      list.push({ value: device.id, title: device.name, off: true });
    }
  }
  if (model.value !== '' && !list.some(({ value }) => value === model.value)) {
    list.push({ value: model.value, title: savedNames()[model.value]?.name ?? 'Unknown device', off: !store.isConnected(model.value) });
  }

  return list;
});
</script>

<template>
  <v-select
    :model-value="model || null"
    :items="items"
    label="Device"
    density="compact"
    variant="outlined"
    :error="model === ''"
    hide-details
    no-data-text="No device for this yet"
    @update:model-value="model = $event ?? ''"
  >
    <template #item="{ props: itemProps, item }">
      <v-list-item v-bind="itemProps" :subtitle="item.raw.off ? 'Not connected' : undefined" />
    </template>
    <template v-if="model !== '' && !store.isConnected(model)" #append-inner>
      <v-icon icon="mdi-power-plug-off-outline" size="small" color="warning" title="Not connected right now" />
    </template>
  </v-select>
</template>
