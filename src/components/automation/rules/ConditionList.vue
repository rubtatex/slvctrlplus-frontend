<script setup lang="ts">
import { useAutomationDevicesStore } from '@/stores/automationDevices';
import { initialComparison, opsFor } from '@/automation/rules/model';
import type { Condition, Conditions, Reading } from '@/automation/rules/model';
import DeviceSelect from './DeviceSelect.vue';
import NumberInput from './NumberInput.vue';
import ReadingSelect from './ReadingSelect.vue';
import ReadingValue from './ReadingValue.vue';
import RuleRow from './RuleRow.vue';

const model = defineModel<Conditions>({ required: true });
const store = useAutomationDevicesStore();

const icons: Record<Condition['type'], string> = {
  reading: 'mdi-gauge', connection: 'mdi-power-plug-outline', chance: 'mdi-dice-multiple',
};
const kinds: { title: string; create: () => Condition }[] = [
  { title: 'A reading of a device', create: () => ({ type: 'reading', device: '', attribute: '', op: 'above', value: 0 }) },
  { title: 'A device is connected or not', create: () => ({ type: 'connection', device: '', is: true }) },
  { title: 'Luck', create: () => ({ type: 'chance', percent: 50 }) },
];

const readingOf = (condition: Extract<Condition, { type: 'reading' }>): Reading | undefined =>
  store.find(condition.device)?.readings.find(({ name }) => name === condition.attribute);
</script>

<template>
  <div class="conditions">
    <v-btn-toggle v-if="model.list.length > 1" v-model="model.match" mandatory density="compact" variant="outlined" color="primary">
      <v-btn value="all" size="small">All of these</v-btn>
      <v-btn value="any" size="small">Any of these</v-btn>
    </v-btn-toggle>
    <RuleRow v-for="(condition, index) in model.list" :key="index" :icon="icons[condition.type]" @remove="model.list.splice(index, 1)">
      <NumberInput v-if="condition.type === 'chance'" v-model="condition.percent" label="Chance" :min="0" :max="100" unit="% of the time" />
      <div v-else-if="condition.type === 'connection'" class="fields">
        <DeviceSelect v-model="condition.device" />
        <v-select
          v-model="condition.is"
          :items="[{ value: true, title: 'is connected' }, { value: false, title: 'is not connected' }]"
          density="compact"
          variant="outlined"
          hide-details
        />
      </div>
      <div v-else class="fields">
        <ReadingSelect
          v-model:device="condition.device"
          v-model:attribute="condition.attribute"
          @picked="Object.assign(condition, initialComparison($event))"
        />
        <v-select v-model="condition.op" :items="opsFor(readingOf(condition))" density="compact" variant="outlined" hide-details />
        <ReadingValue v-model="condition.value" :reading="readingOf(condition)" />
      </div>
    </RuleRow>
    <v-menu>
      <template #activator="{ props: menu }">
        <v-btn v-bind="menu" class="conditions__add" prepend-icon="mdi-plus" variant="tonal" size="small">Add a condition</v-btn>
      </template>
      <v-list density="compact">
        <v-list-item v-for="kind in kinds" :key="kind.title" :prepend-icon="icons[kind.create().type]" :title="kind.title" @click="model.list.push(kind.create())" />
      </v-list>
    </v-menu>
  </div>
</template>

<style scoped>
.conditions {
  display: grid;
  gap: 8px;
}

.conditions__add,
.conditions > .v-btn-group {
  justify-self: start;
}
</style>
