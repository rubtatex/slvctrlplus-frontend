<script setup lang="ts">
import { noConditions } from '@/automation/rules/model';
import type { RepeatStep, Step } from '@/automation/rules/model';
import ActionFields from './ActionFields.vue';
import ConditionList from './ConditionList.vue';
import NumberInput from './NumberInput.vue';
import NumberSourceField from './NumberSourceField.vue';
import RuleRow from './RuleRow.vue';

defineOptions({ name: 'StepList' });

const model = defineModel<Step[]>({ required: true });

const icons: Record<Step['type'], string> = {
  action: 'mdi-flash-outline', wait: 'mdi-timer-sand', repeat: 'mdi-repeat',
  choose: 'mdi-source-branch', log: 'mdi-note-text-outline', stop: 'mdi-stop-circle-outline',
};
const kinds: { title: string; create: () => Step }[] = [
  { title: 'Do something with a device', create: () => ({ type: 'action', device: '', action: '', params: {} }) },
  { title: 'Wait', create: () => ({ type: 'wait', seconds: 5 }) },
  { title: 'Repeat', create: () => ({ type: 'repeat', times: 3, steps: [] }) },
  { title: 'If … otherwise', create: () => ({ type: 'choose', if: noConditions(), then: [], else: [] }) },
  { title: 'Write in the log', create: () => ({ type: 'log', text: '' }) },
  { title: 'Stop the automation', create: () => ({ type: 'stop' }) },
];

const repeatModes = [
  { value: 'times', title: 'a number of times' },
  { value: 'while', title: 'as long as' },
  { value: 'forever', title: 'until the rule is stopped' },
];
const repeatMode = (step: RepeatStep) => (step.while ? 'while' : step.times === undefined ? 'forever' : 'times');

function setRepeatMode(step: RepeatStep, mode: string): void {
  delete step.while;
  delete step.times;
  if (mode === 'times') step.times = 3;
  if (mode === 'while') step.while = noConditions();
}

function move(index: number, by: -1 | 1): void {
  const [step] = model.value.splice(index, 1);
  if (step) model.value.splice(index + by, 0, step);
}
</script>

<template>
  <div class="steps">
    <RuleRow
      v-for="(step, index) in model"
      :key="index"
      :icon="icons[step.type]"
      movable
      :can-move-up="index > 0"
      :can-move-down="index < model.length - 1"
      @move="move(index, $event)"
      @remove="model.splice(index, 1)"
    >
      <ActionFields v-if="step.type === 'action'" :model-value="step" />
      <NumberSourceField v-else-if="step.type === 'wait'" v-model="step.seconds" label="Wait" :min="0" :max="86400" unit="s" />
      <template v-else-if="step.type === 'repeat'">
        <div class="fields">
          <v-select
            :model-value="repeatMode(step)"
            :items="repeatModes"
            label="Repeat"
            density="compact"
            variant="outlined"
            hide-details
            @update:model-value="setRepeatMode(step, $event)"
          />
          <NumberInput
            v-if="step.times !== undefined"
            :model-value="step.times"
            label="Times"
            :min="1"
            :max="100000"
            :step="1"
            @update:model-value="step.times = Math.round($event)"
          />
        </div>
        <ConditionList v-if="step.while" v-model="step.while" />
        <StepList v-model="step.steps" />
      </template>
      <template v-else-if="step.type === 'choose'">
        <div class="steps__title">If</div>
        <ConditionList v-model="step.if" />
        <div class="steps__title">Then</div>
        <StepList v-model="step.then" />
        <div class="steps__title">Otherwise</div>
        <StepList v-model="step.else" />
      </template>
      <v-text-field v-else-if="step.type === 'log'" v-model="step.text" label="Write in the log" density="compact" variant="outlined" hide-details />
      <span v-else>Stop the automation</span>
    </RuleRow>
    <v-menu>
      <template #activator="{ props: menu }">
        <v-btn v-bind="menu" class="steps__add" prepend-icon="mdi-plus" variant="tonal" size="small">Add an action</v-btn>
      </template>
      <v-list density="compact">
        <v-list-item v-for="kind in kinds" :key="kind.title" :prepend-icon="icons[kind.create().type]" :title="kind.title" @click="model.push(kind.create())" />
      </v-list>
    </v-menu>
  </div>
</template>

<style scoped>
.steps {
  display: grid;
  gap: 8px;
}

.steps__add {
  justify-self: start;
}

.steps__title {
  font-weight: 500;
}
</style>
