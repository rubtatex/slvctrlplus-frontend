<script setup lang="ts">
import { computed } from 'vue';
import type { NumberSource, Reading } from '@/automation/rules/model';
import NumberInput from './NumberInput.vue';
import ReadingSelect from './ReadingSelect.vue';

// A number: written down, drawn at random, or following a reading of a device
const props = defineProps<{ label: string; min?: number; max?: number; step?: number; unit?: string; help?: string }>();
const model = defineModel<NumberSource>({ required: true });

const kinds = [
  { value: 'fixed', title: 'A set value', icon: 'mdi-numeric' },
  { value: 'random', title: 'Random, between two values', icon: 'mdi-dice-multiple' },
  { value: 'reading', title: 'Follow a reading of a device', icon: 'mdi-chart-line' },
] as const;
type Kind = (typeof kinds)[number]['value'];

const kind = computed<Kind>(() => (typeof model.value === 'number' ? 'fixed' : 'random' in model.value ? 'random' : 'reading'));
const icon = computed(() => kinds.find(({ value }) => value === kind.value)?.icon);
const hasSlider = computed(() => props.min !== undefined && props.max !== undefined && props.max - props.min <= 1000);
const fixed = computed({ get: () => Number(model.value), set: (value) => { model.value = value; } });

function setKind(next: Kind): void {
  if (next === kind.value) return;
  const low = props.min ?? 0;
  const high = props.max ?? Math.max(low + 10, typeof model.value === 'number' ? model.value : 0);

  if (next === 'fixed') model.value = low;
  else if (next === 'random') model.value = { random: [low, high] };
  else model.value = { reading: { device: '', attribute: '', from: [0, 100], to: [low, high] } };
}

function onPicked(reading: Reading): void {
  if (typeof model.value === 'object' && 'reading' in model.value && reading.min !== undefined && reading.max !== undefined) {
    model.value.reading.from = [reading.min, reading.max];
  }
}
</script>

<template>
  <div class="source">
    <div class="source__main">
      <template v-if="typeof model === 'number'">
        <v-slider
          v-if="hasSlider"
          v-model="fixed"
          :label="label"
          :min="min"
          :max="max"
          :step="step ?? 1"
          color="primary"
          density="compact"
          hide-details
        />
        <NumberInput
          v-model="fixed"
          :label="hasSlider ? undefined : label"
          :min="min"
          :max="max"
          :step="step"
          :unit="unit"
          :hint="help"
          :class="{ source__number: hasSlider }"
        />
      </template>
      <template v-else-if="'random' in model">
        <NumberInput v-model="model.random[0]" :label="`${label}, from`" :min="min" :max="max" :step="step" :unit="unit" />
        <NumberInput v-model="model.random[1]" label="to" :min="min" :max="max" :step="step" :unit="unit" />
      </template>
      <div v-else class="source__follow">
        <div class="text-body-2 text-medium-emphasis">{{ label }} follows</div>
        <div class="source__row">
          <ReadingSelect
            v-model:device="model.reading.device"
            v-model:attribute="model.reading.attribute"
            numbers-only
            @picked="onPicked"
          />
        </div>
        <div class="source__row">
          <NumberInput v-model="model.reading.from[0]" label="When it reads" />
          <NumberInput v-model="model.reading.to[0]" :label="`${label} is`" :min="min" :max="max" :unit="unit" />
        </div>
        <div class="source__row">
          <NumberInput v-model="model.reading.from[1]" label="When it reads" />
          <NumberInput v-model="model.reading.to[1]" :label="`${label} is`" :min="min" :max="max" :unit="unit" />
        </div>
        <div class="text-caption text-medium-emphasis">In between, it follows in proportion. It is read when the action runs.</div>
      </div>
    </div>
    <v-menu>
      <template #activator="{ props: menu }">
        <v-btn v-bind="menu" :icon="icon" variant="text" size="small" :aria-label="`Where ${label} comes from`" :title="`Where ${label} comes from`" />
      </template>
      <v-list density="compact">
        <v-list-item
          v-for="item in kinds"
          :key="item.value"
          :prepend-icon="item.icon"
          :title="item.title"
          :active="item.value === kind"
          @click="setKind(item.value)"
        />
      </v-list>
    </v-menu>
  </div>
</template>

<style scoped>
.source {
  display: flex;
  align-items: flex-start;
  gap: 4px;
}

.source__main {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.source__main > * {
  flex: 1 1 110px;
}

.source__main > .v-slider {
  flex: 3 1 180px;
}

.source__main > .source__number {
  flex: 0 1 130px;
}

.source__follow {
  display: grid;
  gap: 8px;
}

.source__row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px;
}
</style>
