<script setup lang="ts">
import { computed } from 'vue';
import { useRequiredSocketIO } from '@/plugins/vueSocketIOClient';
import type Device from '@/model/devices/Device';
import type { DeviceAttribute, IntRangeDeviceAttribute } from '@/model/devices/Device';
import DeviceCommunicator from '@/helper/DeviceCommunicator';
import CommunityPatternControl from '@/components/device/CommunityPatternControl.vue';
import LevelBar from '@/components/device/LevelBar.vue';
import DeviceBatteryFooter from '@/components/device/DeviceBatteryFooter.vue';

// Card of the DG-LAB Opossum (two-channel vibration controller)
interface Props {
  device: Device<Record<string, DeviceAttribute>>;
}

const props = defineProps<Props>();
const io = useRequiredSocketIO();
const deviceComm = new DeviceCommunicator(props.device, io);

const channels = [
  { key: 'A', label: '1st' },
  { key: 'B', label: '2nd' },
] as const;

const numberOf = (name: string, fallback: number) => {
  const value = props.device.attributes[name]?.value;

  return typeof value === 'number' ? value : fallback;
};

const max = computed(() => (props.device.attributes.strengthA as IntRangeDeviceAttribute | undefined)?.max ?? 200);
const paused = computed(() => props.device.attributes.paused?.value === true);
const stopped = computed(() => numberOf('strengthA', 0) === 0 && numberOf('strengthB', 0) === 0);

function send(name: string, value: number | boolean): void {
  deviceComm.setAttribute(name, value as never);
}

// A level going up is held back a little so a drag does not flood the device; going down is not
const pending = new Map<string, number>();

function setLevel(name: string, value: number): void {
  window.clearTimeout(pending.get(name));

  if (value < numberOf(name, 0)) {
    send(name, value);
    return;
  }

  pending.set(name, window.setTimeout(() => send(name, value), 60));
}

function stop(): void {
  for (const timer of pending.values()) {
    window.clearTimeout(timer);
  }
  send('strengthA', 0);
  send('strengthB', 0);
}

</script>

<template>
  <div class="opossum" data-opossum>
    <div class="opossum__bars">
      <LevelBar
        v-for="channel in channels"
        :key="channel.key"
        :label="channel.label"
        :value="numberOf(`strength${channel.key}`, 0)"
        :limit="max"
        :max="max"
        :show-limit="false"
        :data-channel="channel.key"
        @update:value="(value) => setLevel(`strength${channel.key}`, value)"
      />
    </div>

    <div class="opossum__side">
      <div class="d-flex ga-2">
        <v-btn
          class="flex-grow-1"
          color="error"
          variant="flat"
          prepend-icon="mdi-stop"
          :disabled="stopped"
          data-opossum-stop
          @click="stop"
        >
          Stop
        </v-btn>
        <v-btn
          class="flex-grow-1"
          variant="tonal"
          :color="paused ? 'success' : undefined"
          :prepend-icon="paused ? 'mdi-play' : 'mdi-pause'"
          data-opossum-pause
          @click="send('paused', !paused)"
        >
          {{ paused ? 'Resume' : 'Pause' }}
        </v-btn>
      </div>
      <p class="text-caption text-medium-emphasis mt-1 mb-3">
        <template v-if="paused">Vibration is off. Levels are kept.</template>
      </p>

      <div v-for="channel in channels" :key="channel.key" class="mb-2" :data-vibration="channel.key">
        <div class="text-body-2">
          {{ channel.label }} vibration
          <span class="text-medium-emphasis">({{ numberOf(`vibration${channel.key}`, 0) }} %)</span>
        </div>
        <v-slider
          :model-value="numberOf(`vibration${channel.key}`, 0)"
          :min="0"
          :max="100"
          :step="1"
          color="primary"
          density="compact"
          hide-details
          :aria-label="`${channel.label} vibration`"
          @update:model-value="(value) => setLevel(`vibration${channel.key}`, value)"
        />
      </div>

      <CommunityPatternControl :device="device" />
    </div>
  </div>

  <DeviceBatteryFooter :level="device.attributes.battery?.value" />
</template>

<style scoped>
.opossum {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.opossum__bars > * {
  max-width: 80px;
}

.opossum__bars {
  display: flex;
  gap: 12px;
  /* Centred when the side panel has dropped under them */
  flex: 1 0 150px;
  justify-content: center;
}

.opossum__side {
  /* Next to the bars when there is room, under them on a narrow card */
  flex: 1 1 170px;
  min-width: 0;
}
</style>
