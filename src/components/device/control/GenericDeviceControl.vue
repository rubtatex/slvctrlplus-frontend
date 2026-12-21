<script setup lang="ts">
import { computed } from 'vue';
import { useRequiredSocketIO } from '@/plugins/vueSocketIOClient';
import type Device from '@/model/devices/Device';
import type { DeviceAttribute, IntRangeDeviceAttribute } from '@/model/devices/Device';
import DeviceCommunicator from '@/helper/DeviceCommunicator';
import DebouncedSlider from '@/components/device/DebouncedSlider.vue';
import DebouncedTextField from '@/components/device/DebouncedTextField.vue';
import {isBoolDeviceAttribute, isFloatDeviceAttribute, isIntDeviceAttribute, isIntRangeDeviceAttribute, isListDeviceAttribute, isStringDeviceAttribute, typedEntries} from '@/utils/utils';

interface Props {
  device: Device<Record<string, DeviceAttribute>>;
}

const props = defineProps<Props>();
const io = useRequiredSocketIO();

const deviceComm = new DeviceCommunicator(props.device, io);

// A read-only battery level is shown as an icon at the bottom of the card, like on the other
// devices, instead of as a greyed-out number field among the controls
const isBattery = (attr: DeviceAttribute): boolean =>
  attr.modifier === 'ro' && typeof attr.value === 'number' && /battery/i.test(`${attr.name} ${attr.label ?? ''}`);

const controls = computed(() => typedEntries(props.device.attributes).filter(([, attr]) => !isBattery(attr)));

const batteries = computed(() => typedEntries(props.device.attributes)
  .filter(([, attr]) => isBattery(attr))
  .map(([key, attr]) => {
    const level = Math.max(0, Math.min(100, Math.round(attr.value as number)));
    // Material icons exist for every 10 %: mdi-battery-10 … mdi-battery-90, then mdi-battery when full
    const step = Math.round(level / 10) * 10;

    return {
      key,
      level,
      icon: step >= 100 ? 'mdi-battery' : step <= 0 ? 'mdi-battery-alert-variant-outline' : `mdi-battery-${step}`,
      color: level <= 10 ? 'error' : level <= 30 ? 'warning' : undefined,
    };
  }));

// A Buttplug.io toy counts its strength in its own number of levels (20 on a Lovense): show it
// as a percentage instead, which reads the same on every toy
const FULL = 100;

const isPercent = (attr: DeviceAttribute): attr is IntRangeDeviceAttribute =>
  props.device.type === 'buttplugIo' && isIntRangeDeviceAttribute(attr) && attr.min === 0 && attr.max > 0;

const percentAttribute = (attr: IntRangeDeviceAttribute): IntRangeDeviceAttribute =>
  ({ ...attr, min: 0, max: FULL, incrementStep: FULL / attr.max });

const toPercent = (attr: IntRangeDeviceAttribute): number => Math.round((attr.value ?? 0) * FULL / attr.max);

const fromPercent = (attr: IntRangeDeviceAttribute, percent: number): number =>
  Math.max(0, Math.min(attr.max, Math.round(percent * attr.max / FULL)));

// Buttplug.io names a feature by its kind and position ("Vibrate-0") and most toys add no
// description: say what it does instead, with a number only when the toy has several
const featureNames: Record<string, string> = {
  Vibrate: 'Vibration',
  Rotate: 'Rotation',
  Oscillate: 'Oscillation',
  Constrict: 'Constriction',
  Inflate: 'Inflation',
  Position: 'Position',
};

const labelOf = (attr: DeviceAttribute): string => {
  if (attr.label !== undefined && attr.label.trim() !== '') {
    return attr.label;
  }

  const [, kind, position] = /^([A-Za-z]+)-(\d+)$/.exec(attr.name) ?? [];

  if (props.device.type !== 'buttplugIo' || kind === undefined || position === undefined) {
    return attr.name;
  }

  const sameKind = Object.keys(props.device.attributes).filter((name) => name.startsWith(`${kind}-`)).length;
  const name = featureNames[kind] ?? kind;

  return sameKind > 1 ? `${name} ${Number(position) + 1}` : name;
};

const hasUom = (attr: DeviceAttribute): attr is DeviceAttribute & { uom: string } => {
  return 'uom' in attr && typeof attr.uom === 'string';
}
</script>

<template>
  <div :key="key" v-for="[key, attr] in controls">
    <dl>
      <dt>
        <label>{{ labelOf(attr) }}<span v-if="!isPercent(attr) && hasUom(attr)"> ({{ attr.uom }})</span></label>
      </dt>
      <dd>
        <v-switch
          v-if="isBoolDeviceAttribute(attr)"
          :model-value="attr.value"
          color="primary"
          :hide-details="true"
          class="pa-0 ma-0"
          @update:modelValue="value => deviceComm.setAttribute(attr.name, value)"
          :disabled="attr.modifier === 'ro'"
        ></v-switch>

        <v-select
          v-if="isListDeviceAttribute(attr)"
          :model-value="attr.value"
          :items="(attr.values || []).map(e => ({ title: e.value, value: e.key }))"
          color="primary"
          class="pa-0 mt-2"
          @update:modelValue="value => deviceComm.setAttribute(attr.name, value)"
          :disabled="attr.modifier === 'ro'"
        ></v-select>

        <DebouncedTextField
          v-if="isStringDeviceAttribute(attr) || isFloatDeviceAttribute(attr) || isIntDeviceAttribute(attr)"
          :model-value="attr.value"
          color="primary"
          class="pa-0 ma-0"
          :type="attr.type === 'str' ? 'text' : 'number'"
          @update:modelValue="value => deviceComm.setAttribute(attr.name, value)"
          :disabled="attr.modifier === 'ro'"
          :debounce-ms="100"
        />

        <DebouncedSlider
          v-if="isPercent(attr)"
          :model-value="toPercent(attr)"
          @update:model-value="value => deviceComm.setAttribute(attr.name, fromPercent(attr, value))"
          :attribute="percentAttribute(attr)"
          :disabled="attr.modifier === 'ro'"
          :slider-debounce="50"
          :input-debounce="100"
          suffix="%"
          data-percent-slider
        />

        <DebouncedSlider
          v-else-if="isIntRangeDeviceAttribute(attr)"
          :model-value="attr.value"
          @update:model-value="value => deviceComm.setAttribute(attr.name, value)"
          :attribute="attr"
          :disabled="attr.modifier === 'ro'"
          :slider-debounce="50"
          :input-debounce="100"
        />
      </dd>
    </dl>
  </div>

  <template v-if="batteries.length > 0">
    <v-divider />
    <v-footer class="px-0 mt-4 mx-1">
      <v-row align="center" no-gutters>
        <v-spacer />
        <v-col v-for="battery in batteries" :key="battery.key" cols="auto" class="ml-3">
          <v-tooltip location="left">
            <template #activator="{ props: tooltip }">
              <span v-bind="tooltip" data-battery>
                <v-icon :icon="battery.icon" :color="battery.color" />
                <span class="text-caption">{{ battery.level }}%</span>
              </span>
            </template>
            Battery level: {{ battery.level }}%
          </v-tooltip>
        </v-col>
      </v-row>
    </v-footer>
  </template>
</template>
