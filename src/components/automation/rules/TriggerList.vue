<script setup lang="ts">
import { useAutomationDevicesStore } from '@/stores/automationDevices';
import { initialComparison, opsFor } from '@/automation/rules/model';
import type { Reading, Scalar, Trigger } from '@/automation/rules/model';
import DeviceSelect from './DeviceSelect.vue';
import NumberInput from './NumberInput.vue';
import ReadingSelect from './ReadingSelect.vue';
import ReadingValue from './ReadingValue.vue';
import RuleRow from './RuleRow.vue';

const model = defineModel<Trigger[]>({ required: true });
const store = useAutomationDevicesStore();

const kinds: { icon: string; title: string; create: () => Trigger }[] = [
  { icon: 'mdi-gauge', title: 'A reading of a device', create: () => ({ type: 'reading', device: '', attribute: '', op: 'above', value: 0 }) },
  { icon: 'mdi-bell-ring-outline', title: 'Something a device reports', create: () => ({ type: 'event', device: '', event: '' }) },
  { icon: 'mdi-power-plug-outline', title: 'A device connects or disconnects', create: () => ({ type: 'connection', device: '', is: true }) },
  { icon: 'mdi-timer-outline', title: 'Every so often', create: () => ({ type: 'every', seconds: 60 }) },
  { icon: 'mdi-play', title: 'The automation starts', create: () => ({ type: 'start' }) },
  { icon: 'mdi-stop', title: 'The automation stops', create: () => ({ type: 'stop' }) },
];
const icons: Record<Trigger['type'], string> = {
  reading: 'mdi-gauge', event: 'mdi-bell-ring-outline', connection: 'mdi-power-plug-outline',
  every: 'mdi-timer-outline', start: 'mdi-play', stop: 'mdi-stop',
};

type ReadingTrigger = Extract<Trigger, { type: 'reading' }>;

const readingOf = (trigger: ReadingTrigger): Reading | undefined =>
  store.find(trigger.device)?.readings.find(({ name }) => name === trigger.attribute);
const triggerOps = (trigger: ReadingTrigger) => [...opsFor(readingOf(trigger)), { value: 'changes', title: 'changes' }];
const eventsOf = (id: string) => (store.find(id)?.events ?? []).map((event) => ({ value: event.id, title: event.label }));

function setOp(trigger: ReadingTrigger, op: ReadingTrigger['op']): void {
  trigger.op = op;
  if (op === 'changes') {
    delete trigger.value;
    delete trigger.forSeconds;
  } else if (trigger.value === undefined) {
    const reading = readingOf(trigger);
    trigger.value = reading ? initialComparison(reading).value : 0;
  }
}

function setEventDevice(trigger: Extract<Trigger, { type: 'event' }>, id: string): void {
  if (id === trigger.device) return;
  trigger.device = id;
  trigger.event = store.find(id)?.events[0]?.id ?? '';
}

function setForSeconds(trigger: ReadingTrigger, seconds: number): void {
  if (seconds > 0) trigger.forSeconds = seconds;
  else delete trigger.forSeconds;
}
</script>

<template>
  <div class="d-grid ga-2">
    <template v-for="(trigger, index) in model" :key="index">
      <div v-if="index > 0" class="text-caption text-medium-emphasis text-center">or</div>
      <RuleRow :icon="icons[trigger.type]" @remove="model.splice(index, 1)">
        <span v-if="trigger.type === 'start'">When the automation starts</span>
        <span v-else-if="trigger.type === 'stop'">
          When the automation stops
          <span class="d-block text-caption text-medium-emphasis">Use it to switch things off. It has 10 seconds at most.</span>
        </span>
        <NumberInput v-else-if="trigger.type === 'every'" v-model="trigger.seconds" label="Every" :min="0.1" :max="86400" unit="seconds" />
        <div v-else-if="trigger.type === 'connection'" class="fields">
          <DeviceSelect v-model="trigger.device" />
          <v-select
            v-model="trigger.is"
            :items="[{ value: true, title: 'connects' }, { value: false, title: 'disconnects' }]"
            density="compact"
            variant="outlined"
            hide-details
          />
        </div>
        <div v-else-if="trigger.type === 'event'" class="fields">
          <DeviceSelect :model-value="trigger.device" offers="events" @update:model-value="setEventDevice(trigger, $event)" />
          <v-select
            :model-value="trigger.event || null"
            :items="eventsOf(trigger.device)"
            label="Reports"
            density="compact"
            variant="outlined"
            :error="trigger.event === ''"
            hide-details
            @update:model-value="trigger.event = $event ?? ''"
          />
        </div>
        <div v-else class="fields">
          <ReadingSelect
            v-model:device="trigger.device"
            v-model:attribute="trigger.attribute"
            @picked="Object.assign(trigger, initialComparison($event))"
          />
          <v-select
            :model-value="trigger.op"
            :items="triggerOps(trigger)"
            density="compact"
            variant="outlined"
            hide-details
            @update:model-value="setOp(trigger, $event as ReadingTrigger['op'])"
          />
          <template v-if="trigger.op !== 'changes'">
            <ReadingValue
              :model-value="(trigger.value ?? 0) as Scalar"
              :reading="readingOf(trigger)"
              @update:model-value="trigger.value = $event"
            />
            <NumberInput
              :model-value="trigger.forSeconds ?? 0"
              label="For at least"
              :min="0"
              :max="86400"
              unit="s"
              @update:model-value="setForSeconds(trigger, $event)"
            />
          </template>
        </div>
      </RuleRow>
    </template>
    <v-menu>
      <template #activator="{ props: menu }">
        <v-btn v-bind="menu" class="justify-self-start" prepend-icon="mdi-plus" variant="tonal" size="small">Add a trigger</v-btn>
      </template>
      <v-list density="compact">
        <v-list-item v-for="kind in kinds" :key="kind.title" :prepend-icon="kind.icon" :title="kind.title" @click="model.push(kind.create())" />
      </v-list>
    </v-menu>
  </div>
</template>

<style scoped>
.d-grid {
  display: grid;
}

.justify-self-start {
  justify-self: start;
}
</style>
