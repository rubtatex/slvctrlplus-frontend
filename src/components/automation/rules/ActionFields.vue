<script setup lang="ts">
import { computed } from 'vue';
import { useAutomationDevicesStore } from '@/stores/automationDevices';
import { initialParam } from '@/automation/rules/model';
import type { ActionStep, DeviceAction } from '@/automation/rules/model';
import DeviceSelect from './DeviceSelect.vue';
import ParamField from './ParamField.vue';

const step = defineModel<ActionStep>({ required: true });
const store = useAutomationDevicesStore();

const actions = computed(() => store.find(step.value.device)?.actions ?? []);
const action = computed(() => actions.value.find(({ id }) => id === step.value.action));
const items = computed(() => {
  const list = actions.value.map(({ id, label, icon }) => ({ value: id, title: label, icon: icon ?? 'mdi-tune' }));

  return step.value.action === '' || action.value !== undefined
    ? list
    : [...list, { value: step.value.action, title: step.value.action.replace(/^\w+:/, ''), icon: 'mdi-help' }];
});

function pick(next: DeviceAction | undefined): void {
  step.value.action = next?.id ?? '';
  step.value.params = Object.fromEntries((next?.params ?? []).map((param) => [param.id, initialParam(param)]));
}

function pickDevice(id: string): void {
  if (id === step.value.device) return;
  step.value.device = id;
  const same = store.find(id)?.actions.find((candidate) => candidate.id === step.value.action);

  // The settings only carry over to a device of the same kind
  if (!same || same.params.map((param) => param.id).join() !== Object.keys(step.value.params).join()) {
    pick(undefined);
  }
}
</script>

<template>
  <div class="fields">
    <DeviceSelect :model-value="step.device" offers="actions" @update:model-value="pickDevice" />
    <v-autocomplete
      :model-value="step.action || null"
      :items="items"
      label="Action"
      density="compact"
      variant="outlined"
      :error="step.action === ''"
      :disabled="step.device === ''"
      hide-details
      @update:model-value="pick(actions.find(({ id }) => id === $event))"
    >
      <template #item="{ props: itemProps, item }">
        <v-list-item v-bind="itemProps" :prepend-icon="item.raw.icon" />
      </template>
    </v-autocomplete>
  </div>
  <div v-if="action?.description" class="text-caption text-medium-emphasis">{{ action.description }}</div>
  <div v-if="action && action.params.length > 0" class="params">
    <ParamField
      v-for="param in action.params"
      :key="`${step.action}.${param.id}`"
      :param="param"
      :model-value="step.params[param.id] ?? initialParam(param)"
      @update:model-value="step.params[param.id] = $event"
    />
  </div>
  <div v-else-if="step.action !== '' && !action" class="text-caption text-medium-emphasis">
    Its settings show when the device offers this action. They are kept as they are.
  </div>
</template>

<style scoped>
.params {
  display: grid;
  gap: 10px;
}
</style>
