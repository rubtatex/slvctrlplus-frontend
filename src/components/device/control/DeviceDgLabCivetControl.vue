<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRequiredSocketIO } from '@/plugins/vueSocketIOClient';
import type Device from '@/model/devices/Device';
import type { DeviceAttribute, IntRangeDeviceAttribute } from '@/model/devices/Device';
import DeviceCommunicator from '@/helper/DeviceCommunicator';
import DeviceBatteryFooter from '@/components/device/DeviceBatteryFooter.vue';

// Card of the DG-LAB Civet (edging sensor)
interface Props {
  device: Device<Record<string, DeviceAttribute>>;
}

const props = defineProps<Props>();
const io = useRequiredSocketIO();
const deviceComm = new DeviceCommunicator(props.device, io);

const numberOf = (name: string, fallback: number) => {
  const value = props.device.attributes[name]?.value;

  return typeof value === 'number' ? value : fallback;
};

function send(name: string, value: number | boolean): void {
  deviceComm.setAttribute(name, value as never);
}

const pressure = computed(() => {
  const value = props.device.attributes.pressure?.value;

  return typeof value === 'number' ? value.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '–';
});

const rangeLimit = computed(() => (props.device.attributes.rangeMax as IntRangeDeviceAttribute | undefined)?.max ?? 50);
const range = ref<[number, number]>([numberOf('rangeMin', 0), numberOf('rangeMax', 20)]);
const dragging = ref(false);

// Follows changes made elsewhere (another browser, an automation), except in the middle of a drag
watch(() => [numberOf('rangeMin', 0), numberOf('rangeMax', 20)] as [number, number], (value) => {
  if (!dragging.value) {
    range.value = value;
  }
});

function onRange(value: [number, number]): void {
  // The two ends never meet: a range of nothing has no percentage
  const [low, high] = value[1] > value[0] ? value : [value[0], value[0] + 1];

  range.value = [low, high];
  if (low !== numberOf('rangeMin', 0)) {
    send('rangeMin', low);
  }
  if (high !== numberOf('rangeMax', 20)) {
    send('rangeMax', high);
  }
}

const meters = computed(() => [
  { key: 'pressure', label: 'Pressure', value: Math.round(numberOf('pressurePercent', 0)), color: 'primary' },
  { key: 'arousal', label: 'Arousal', value: Math.round(numberOf('arousal', 0)), color: 'warning' },
]);

</script>

<template>
  <div data-civet>
    <div class="text-center my-4">
      <span class="text-h3" data-civet-pressure>{{ pressure }}</span>
      <span class="text-body-1 text-medium-emphasis ml-1">kPa</span>
    </div>

    <div class="d-flex align-center justify-center text-body-2">
      Pressure range
      <span class="text-medium-emphasis ml-1">({{ range[0] }}–{{ range[1] }} kPa)</span>
      <v-tooltip location="top" max-width="280">
        <template #activator="{ props: tooltip }">
          <v-icon v-bind="tooltip" class="ml-1" size="small" icon="mdi-information" tabindex="0" aria-label="About the pressure range" />
        </template>
        The pressures that count as 0 % and 100 % on the Pressure bar. Arousal uses the width of the range too:
        the narrower it is, the faster a squeeze fills the bar.
      </v-tooltip>
    </div>
    <v-range-slider
      :model-value="range"
      :min="0"
      :max="rangeLimit"
      :step="1"
      color="primary"
      hide-details
      aria-label="Pressure range"
      data-civet-range
      @start="dragging = true"
      @end="dragging = false"
      @update:model-value="onRange"
    />

    <div v-for="meter in meters" :key="meter.key" class="d-flex align-center mt-2" :data-civet-meter="meter.key">
      <span class="text-body-2 meter-label">{{ meter.label }}</span>
      <v-progress-linear
        :model-value="meter.value"
        :color="meter.color"
        height="10"
        rounded
        class="mx-3"
        :aria-label="meter.label"
      />
      <span class="text-body-2 meter-value">{{ meter.value }}%</span>
    </div>

  </div>

  <DeviceBatteryFooter :level="device.attributes.battery?.value" />
</template>

<style scoped>
.meter-label {
  flex: 0 0 64px;
}

.meter-value {
  flex: 0 0 40px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
