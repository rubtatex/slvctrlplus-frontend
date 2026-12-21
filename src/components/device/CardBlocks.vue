<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue';
import type Device from '@/model/devices/Device';
import type { DeviceAttribute } from '@/model/devices/Device';
import { blocksOf, holds } from '@/model/deviceCard';
import type { CardBlock } from '@/model/deviceCard';
import PatternPreview from '@/components/device/PatternPreview.vue';
import StepSlider from '@/components/device/StepSlider.vue';

// Draws a list of blocks of a described card (see model/deviceCard.ts), groups and rows included
defineOptions({ name: 'CardBlocks' });

type Described = {
  send: (name: string, value: number | boolean) => void;
  setLevel: (name: string, value: number) => void;
  zero: (names: string[]) => void;
  previews: Record<string, Record<string, number[]>>;
};

const props = defineProps<{ device: Device<Record<string, DeviceAttribute>>; blocks: unknown; row?: boolean }>();
const card = inject<Described>('describedCard')!;

const visible = computed(() => blocksOf(props.blocks).filter((block) => block.when === undefined || holds(block.when, props.device)));

type Loose = { value?: unknown; min?: unknown; max?: unknown; values?: { key: unknown; value: unknown }[] };
const attribute = (name: unknown): Loose | undefined => (typeof name === 'string' ? props.device.attributes[name] as Loose | undefined : undefined);
const exists = (name: unknown): boolean => attribute(name) !== undefined;
const numberOf = (name: unknown, fallback = 0): number => {
  const value = attribute(name)?.value;

  return typeof value === 'number' ? value : fallback;
};
const bound = (name: unknown, end: 'min' | 'max', fallback: number): number => {
  const value = attribute(name)?.[end];

  return typeof value === 'number' ? value : fallback;
};
const isOn = (name: unknown): boolean => attribute(name)?.value === true;
const options = (name: unknown) => attribute(name)?.values ?? [];
const text = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);
const disabled = (block: { disabledWhen?: unknown }): boolean => block.disabledWhen !== undefined && holds(block.disabledWhen, props.device);

// The key of the option picked in a list
function choose(name: string, value: unknown): void {
  if (typeof value === 'number' || typeof value === 'boolean') {
    card.send(name, value);
  }
}

// What a block needs from the device to be drawn at all
function usable(block: CardBlock): boolean {
  switch (block.type) {
    case 'toggle': case 'action': case 'select': case 'slider': case 'reading': case 'meter':
      return exists(block.attribute);
    case 'zero':
      return Array.isArray(block.attributes) && block.attributes.some(exists);
    case 'range':
      return exists(block.low) && exists(block.high);
    case 'note':
      return typeof block.text === 'string';
    case 'row': case 'group':
      return true;
    default:
      return false;
  }
}

const preview = (block: { previews?: unknown }, label: unknown): number[] | null => {
  const shapes = typeof block.previews === 'string' ? card.previews[block.previews] : undefined;
  const levels = shapes?.[String(label)];

  return Array.isArray(levels) && levels.every((level) => typeof level === 'number') ? levels : null;
};

const reading = (block: { attribute: string; decimals?: unknown }): string => {
  const value = attribute(block.attribute)?.value;
  const decimals = typeof block.decimals === 'number' ? Math.max(0, Math.min(3, block.decimals)) : 0;

  return typeof value === 'number'
    ? value.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : '–';
};

// --- Two-ended sliders: follow the device, except in the middle of a drag ---
const dragging = ref<string | null>(null);
const ranges = ref<Record<string, [number, number]>>({});
const rangeKey = (block: { low: string; high: string }) => `${block.low}/${block.high}`;
const rangeOf = (block: { low: string; high: string }): [number, number] => ranges.value[rangeKey(block)]
  ?? [numberOf(block.low), numberOf(block.high)];

watch(() => visible.value.flatMap((block) => (block.type === 'range' ? [[rangeKey(block), numberOf(block.low), numberOf(block.high)] as const] : [])), (current) => {
  for (const [key, low, high] of current) {
    if (dragging.value !== key) {
      ranges.value[key] = [low, high];
    }
  }
}, { immediate: true });

function onRange(block: { low: string; high: string }, value: [number, number]): void {
  // The two ends never meet
  const [low, high] = value[1] > value[0] ? value : [value[0], value[0] + 1];

  ranges.value[rangeKey(block)] = [low, high];
  if (low !== numberOf(block.low)) {
    card.send(block.low, low);
  }
  if (high !== numberOf(block.high)) {
    card.send(block.high, high);
  }
}
</script>

<template>
  <div :class="row ? 'd-flex ga-2' : undefined">
    <template v-for="(block, index) in visible" :key="index">
      <template v-if="usable(block)">
        <v-btn
          v-if="block.type === 'toggle'"
          :block="!row"
          :class="row ? 'flex-grow-1' : 'mb-2'"
          :size="block.size === 'large' ? 'large' : undefined"
          :variant="block.variant === 'tonal' ? 'tonal' : 'flat'"
          :color="text((isOn(block.attribute) ? block.on : block.off)?.color) || undefined"
          :prepend-icon="text((isOn(block.attribute) ? block.on : block.off)?.icon) || undefined"
          :data-card-toggle="block.attribute"
          @click="card.send(block.attribute, !isOn(block.attribute))"
        >
          {{ text((isOn(block.attribute) ? block.on : block.off)?.label, isOn(block.attribute) ? 'On' : 'Off') }}
        </v-btn>

        <v-btn
          v-else-if="block.type === 'zero'"
          :block="!row"
          :class="row ? 'flex-grow-1' : 'mb-2'"
          :color="text(block.color, 'error')"
          variant="flat"
          :prepend-icon="text(block.icon, 'mdi-stop')"
          :disabled="block.attributes.every((name) => numberOf(name) === 0)"
          data-card-zero
          @click="card.zero(block.attributes)"
        >
          {{ text(block.label, 'Stop') }}
        </v-btn>

        <v-btn
          v-else-if="block.type === 'action'"
          :block="!row"
          :class="row ? 'flex-grow-1' : 'mb-1'"
          :color="text(block.color) || undefined"
          variant="flat"
          :prepend-icon="text(block.icon) || undefined"
          :disabled="disabled(block)"
          :data-card-action="block.attribute"
          @click="card.send(block.attribute, true)"
        >
          {{ text(block.label, block.attribute) }}
        </v-btn>

        <v-select
          v-else-if="block.type === 'select'"
          :model-value="attribute(block.attribute)?.value"
          :items="options(block.attribute)"
          item-title="value"
          item-value="key"
          :label="text(block.label) || undefined"
          density="compact"
          variant="outlined"
          hide-details
          class="mb-2"
          :data-card-select="block.attribute"
          @update:model-value="(value) => choose(block.attribute, value)"
        >
          <template #selection="{ item }">
            <span class="d-flex align-center ga-2">
              <PatternPreview
                v-if="preview(block, item.title)"
                :levels="preview(block, item.title)!"
                :playing="block.playingWhen !== undefined && holds(block.playingWhen, device)"
              />
              {{ item.title }}
            </span>
          </template>
          <template #item="{ item, props: itemProps }">
            <v-list-item v-bind="itemProps" :data-card-option="item.title">
              <template v-if="preview(block, item.title)" #append>
                <PatternPreview :levels="preview(block, item.title)!" />
              </template>
            </v-list-item>
          </template>
        </v-select>

        <template v-else-if="block.type === 'slider'">
          <StepSlider
            v-if="block.steps"
            :label="text(block.label, block.attribute)"
            :value="numberOf(block.attribute)"
            :min="bound(block.attribute, 'min', 0)"
            :max="bound(block.attribute, 'max', 100)"
            :unit="text(block.unit)"
            :disabled="disabled(block)"
            :note="disabled(block) ? text(block.disabledText) : ''"
            :data-card-slider="block.attribute"
            @update:value="(value) => card.setLevel(block.attribute, value)"
          />
          <div v-else class="mb-2" :data-card-slider="block.attribute">
            <div class="text-body-2">
              {{ text(block.label, block.attribute) }}
              <span class="text-medium-emphasis">({{ numberOf(block.attribute) }}{{ text(block.unit) === '' ? '' : ` ${text(block.unit)}` }})</span>
            </div>
            <v-slider
              :model-value="numberOf(block.attribute)"
              :min="bound(block.attribute, 'min', 0)"
              :max="bound(block.attribute, 'max', 100)"
              :step="1"
              color="primary"
              density="compact"
              hide-details
              :disabled="disabled(block)"
              :aria-label="text(block.label, block.attribute)"
              @update:model-value="(value) => card.setLevel(block.attribute, value)"
            />
          </div>
        </template>

        <div v-else-if="block.type === 'range'" :data-card-range="rangeKey(block)">
          <div class="d-flex align-center justify-center text-body-2">
            {{ text(block.label) }}
            <span class="text-medium-emphasis ml-1">({{ rangeOf(block)[0] }}–{{ rangeOf(block)[1] }}{{ text(block.unit) === '' ? '' : ` ${text(block.unit)}` }})</span>
            <v-tooltip v-if="text(block.help) !== ''" location="top" max-width="280">
              <template #activator="{ props: tooltip }">
                <v-icon v-bind="tooltip" class="ml-1" size="small" icon="mdi-information" tabindex="0" :aria-label="`About: ${text(block.label)}`" />
              </template>
              {{ block.help }}
            </v-tooltip>
          </div>
          <v-range-slider
            :model-value="rangeOf(block)"
            :min="bound(block.low, 'min', 0)"
            :max="bound(block.high, 'max', 100)"
            :step="1"
            color="primary"
            hide-details
            :aria-label="text(block.label, 'Range')"
            @start="dragging = rangeKey(block)"
            @end="dragging = null"
            @update:model-value="(value) => onRange(block, value as [number, number])"
          />
        </div>

        <div v-else-if="block.type === 'reading'" class="text-center my-4" :data-card-reading="block.attribute">
          <span class="text-h3">{{ reading(block) }}</span>
          <span v-if="text(block.unit) !== ''" class="text-body-1 text-medium-emphasis ml-1">{{ block.unit }}</span>
        </div>

        <div v-else-if="block.type === 'meter'" class="d-flex align-center mt-2" :data-card-meter="block.attribute">
          <span class="text-body-2 meter-label">{{ text(block.label, block.attribute) }}</span>
          <v-progress-linear
            :model-value="Math.round(numberOf(block.attribute))"
            :color="text(block.color, 'primary')"
            height="10"
            rounded
            class="mx-3"
            :aria-label="text(block.label, block.attribute)"
          />
          <span class="text-body-2 meter-value">{{ Math.round(numberOf(block.attribute)) }}%</span>
        </div>

        <p v-else-if="block.type === 'note'" class="text-caption text-medium-emphasis mt-1 mb-2">{{ block.text }}</p>

        <CardBlocks v-else-if="block.type === 'row'" :device="device" :blocks="block.blocks" row class="mb-2" />

        <div v-else-if="block.type === 'group'" class="group" :data-card-group="text(block.title)">
          <div v-if="text(block.title) !== '' || exists(block.switch)" class="d-flex align-center mb-1">
            <span class="text-subtitle-2">{{ text(block.title) }}</span>
            <v-spacer />
            <v-btn-toggle
              v-if="exists(block.switch)"
              :model-value="attribute(block.switch)?.value"
              mandatory
              density="compact"
              variant="outlined"
              divided
              :aria-label="`${text(block.title)}: mode`"
              @update:model-value="(value) => choose(block.switch!, value)"
            >
              <v-btn
                v-for="option in options(block.switch)"
                :key="String(option.key)"
                :value="option.key"
                size="x-small"
                :data-card-switch="`${block.switch}:${option.value}`"
              >
                {{ option.value }}
              </v-btn>
            </v-btn-toggle>
          </div>
          <CardBlocks :device="device" :blocks="block.blocks" />
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped>
.group {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  padding-top: 8px;
  margin-bottom: 8px;
}

.meter-label {
  flex: 0 0 64px;
}

.meter-value {
  flex: 0 0 40px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
