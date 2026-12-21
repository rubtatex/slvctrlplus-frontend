<script setup lang="ts">
import { computed } from 'vue';
import { useRequiredSocketIO } from '@/plugins/vueSocketIOClient';
import DeviceCommunicator from '@/helper/DeviceCommunicator';
import CommunityPatternControl from '@/components/device/CommunityPatternControl.vue';
import LevelBar from '@/components/device/LevelBar.vue';
import StepSlider from '@/components/device/StepSlider.vue';
import type { DeviceEstim2b } from '@/model/devices/estim2b/DeviceEstim2b';

// Card of the E-Stim Systems 2B, laid out like the other two-channel e-stim units (DG-LAB Coyote)
interface Props {
  device: DeviceEstim2b;
}

const props = defineProps<Props>();
const io = useRequiredSocketIO();

const deviceComm = new DeviceCommunicator(props.device, io);

const channels = [
  { key: 'channelALevel', label: 'Channel A' },
  { key: 'channelBLevel', label: 'Channel B' },
] as const;

type LevelName = (typeof channels)[number]['key'];
type SliderName = 'pulseFrequency' | 'pulsePwm';

const levelOf = (name: LevelName) => props.device.attributes[name].value ?? 0;
const stopped = computed(() => channels.every((channel) => levelOf(channel.key) === 0));

// A level going up is held back a little so a drag does not flood the device; going down is not
const pending = new Map<string, number>();

function setLevel(name: LevelName, value: number): void {
  window.clearTimeout(pending.get(name));

  if (value < levelOf(name)) {
    deviceComm.setAttribute(name, value);
    return;
  }

  pending.set(name, window.setTimeout(() => deviceComm.setAttribute(name, value), 60));
}

function stop(): void {
  for (const timer of pending.values()) {
    window.clearTimeout(timer);
  }
  for (const channel of channels) {
    deviceComm.setAttribute(channel.key, 0);
  }
}

// What the current mode lets you tune; the 2B does not offer both for every mode
const sliders = computed(() => (['pulseFrequency', 'pulsePwm'] as SliderName[])
  .map((name) => ({ name, attribute: props.device.attributes[name] }))
  .flatMap(({ name, attribute }) => (attribute === undefined ? [] : [{ name, attribute }])));

const sliderTimers = new Map<string, number>();

function setSlider(name: SliderName, value: number): void {
  window.clearTimeout(sliderTimers.get(name));
  sliderTimers.set(name, window.setTimeout(() => deviceComm.setAttribute(name, value), 60));
}

const batteryIcon = computed(() => {
  switch (props.device.attributes.batteryStatus.value) {
    case 'mains':
      return { icon: 'mdi-power-plug', color: undefined };
    case 'full':
      return { icon: 'mdi-battery-90', color: undefined };
    case 'medium':
      return { icon: 'mdi-battery-50', color: undefined };
    case 'low':
      return { icon: 'mdi-battery-30', color: 'warning' };
    case 'critical':
      return { icon: 'mdi-battery-alert-variant-outline', color: 'error' };
    default:
      return { icon: 'mdi-battery', color: '' };
  }
});
</script>

<template>
  <div class="estim" data-estim2b>
    <div class="estim__bars">
      <LevelBar
        v-for="channel in channels"
        :key="channel.key"
        :label="channel.label"
        :value="levelOf(channel.key)"
        :limit="device.attributes[channel.key].max"
        :max="device.attributes[channel.key].max"
        :show-limit="false"
        :data-channel="channel.key"
        @update:value="(value) => setLevel(channel.key, value)"
      />
    </div>

    <div class="estim__side">
      <v-btn
        block
        size="large"
        color="error"
        variant="flat"
        prepend-icon="mdi-stop"
        :disabled="stopped"
        data-estim-stop
        @click="stop"
      >
        Stop
      </v-btn>

      <div class="estim__block mt-4">
        <v-select
          :model-value="device.attributes.mode.value"
          :items="device.attributes.mode.values ?? []"
          item-title="value"
          item-value="key"
          label="Pattern"
          density="compact"
          variant="outlined"
          hide-details
          class="mb-2"
          data-estim-mode
          @update:model-value="(value) => deviceComm.setAttribute('mode', value)"
        />

        <StepSlider
          v-for="slider in sliders"
          :key="slider.name"
          :label="slider.attribute.label ?? slider.name"
          :value="slider.attribute.value ?? slider.attribute.min"
          :min="slider.attribute.min"
          :max="slider.attribute.max"
          :unit="slider.attribute.uom"
          :data-estim-slider="slider.name"
          @update:value="(value) => setSlider(slider.name, value)"
        />
      </div>

      <CommunityPatternControl :device="device" class="mb-2" />

      <div class="estim__block">
        <v-switch
          :model-value="device.attributes.highPowerMode.value"
          label="High power mode"
          color="warning"
          density="compact"
          hide-details
          data-estim-high-power
          @update:model-value="(value) => deviceComm.setAttribute('highPowerMode', value === true)"
        />
      </div>
    </div>
  </div>

  <v-divider class="mt-4" />
  <v-footer class="px-0 mt-4 mx-1">
    <v-row align="center" no-gutters>
      <v-col cols="auto">
        <span v-if="device.attributes.channelsJoined.value"><v-icon icon="mdi-link-variant" class="mb-1" /> Channels joined</span>
      </v-col>
      <v-spacer />
      <v-col cols="auto">
        <v-tooltip location="left">
          <template #activator="{ props: tooltip }">
            <v-icon v-bind="tooltip" :icon="batteryIcon.icon" :color="batteryIcon.color" data-battery />
          </template>
          Battery status: {{ device.attributes.batteryStatus.value }}
        </v-tooltip>
      </v-col>
    </v-row>
  </v-footer>
</template>

<style scoped>
.estim {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.estim__bars > * {
  max-width: 80px;
}

.estim__bars {
  display: flex;
  gap: 12px;
  /* Centred when the side panel has dropped under them */
  flex: 1 0 150px;
  justify-content: center;
}

.estim__side {
  /* Next to the bars when there is room, under them on a narrow card */
  flex: 1 1 170px;
  min-width: 0;
}

.estim__block {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  padding-top: 12px;
  margin-bottom: 8px;
}
</style>
