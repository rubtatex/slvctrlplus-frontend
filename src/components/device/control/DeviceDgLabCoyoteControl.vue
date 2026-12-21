<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRequiredSocketIO } from '@/plugins/vueSocketIOClient';
import type Device from '@/model/devices/Device';
import type { DeviceAttribute, IntRangeDeviceAttribute, ListDeviceAttribute } from '@/model/devices/Device';
import DeviceCommunicator from '@/helper/DeviceCommunicator';
import DeviceBatteryFooter from '@/components/device/DeviceBatteryFooter.vue';
import CommunityPatternControl from '@/components/device/CommunityPatternControl.vue';
import LevelBar from '@/components/device/LevelBar.vue';
import PatternPreview from '@/components/device/PatternPreview.vue';

// Card of the DG-LAB Coyote 2.0 and 3.0 (two-channel e-stim units)
interface Props {
  device: Device<Record<string, DeviceAttribute>>;
}

const props = defineProps<Props>();
const io = useRequiredSocketIO();
const deviceComm = new DeviceCommunicator(props.device, io);

type Channel = 'A' | 'B';
const channels: Channel[] = ['A', 'B'];

const range = (name: string) => props.device.attributes[name] as IntRangeDeviceAttribute | undefined;
const numberOf = (name: string, fallback: number) => {
  const value = props.device.attributes[name]?.value;

  return typeof value === 'number' ? value : fallback;
};

const max = computed(() => range('strengthA')?.max ?? 200);
const paused = computed(() => props.device.attributes.paused?.value === true);
// The limits are rarely touched and must not move by accident: they only do while unlocked
const editingLimits = ref(false);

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

const patterns = computed(() => (props.device.attributes.patternA as ListDeviceAttribute<number, string> | undefined)?.values ?? []);
const isShock = (channel: Channel) => numberOf(`mode${channel}`, 0) === 1;
// The two patterns taken from the DG-LAB documentation come with their own frequencies
const OWN_FREQUENCY = new Set(['Breathing', 'Tide']);
const patternSetsFrequency = (channel: Channel) => !isShock(channel)
  && OWN_FREQUENCY.has(patterns.value.find((pattern) => pattern.key === numberOf(`pattern${channel}`, 0))?.value ?? '');

function stepFrequency(channel: Channel, amount: number): void {
  const attribute = range(`frequency${channel}`);
  if (attribute === undefined) {
    return;
  }

  const next = Math.max(attribute.min, Math.min(attribute.max, numberOf(`frequency${channel}`, attribute.min) + amount));
  send(`frequency${channel}`, next);
}
</script>

<template>
  <div class="coyote" data-coyote>
    <div class="coyote__bars">
      <LevelBar
        v-for="channel in channels"
        :key="channel"
        :label="`Channel ${channel}`"
        :value="numberOf(`strength${channel}`, 0)"
        :limit="numberOf(`limit${channel}`, max)"
        :max="max"
        :editing-limit="editingLimits"
        :data-channel="channel"
        @update:value="(value) => setLevel(`strength${channel}`, value)"
        @update:limit="(value) => setLevel(`limit${channel}`, value)"
      />
    </div>

    <div class="coyote__side">
      <v-btn
        block
        size="large"
        :color="paused ? 'success' : 'error'"
        variant="flat"
        :prepend-icon="paused ? 'mdi-play' : 'mdi-pause'"
        data-coyote-pause
        @click="send('paused', !paused)"
      >
        {{ paused ? 'Resume' : 'Pause' }}
      </v-btn>
      <p class="text-caption text-medium-emphasis mt-1 mb-3" data-coyote-state>
        <template v-if="paused">Output is off. Levels are kept; resuming brings them back gradually.</template>
      </p>

      <div v-for="channel in channels" :key="channel" class="coyote__channel" :data-channel-settings="channel">
        <div class="d-flex align-center mb-1">
          <span class="text-subtitle-2">Channel {{ channel }}</span>
          <v-spacer />
          <v-btn-toggle
            :model-value="numberOf(`mode${channel}`, 0)"
            mandatory
            density="compact"
            variant="outlined"
            divided
            :aria-label="`Channel ${channel} mode`"
            @update:model-value="(value) => send(`mode${channel}`, value)"
          >
            <v-btn :value="0" size="x-small" :data-mode-standard="channel">Standard</v-btn>
            <v-btn :value="1" size="x-small" :data-mode-shock="channel">Shock</v-btn>
          </v-btn-toggle>
        </div>

        <template v-if="isShock(channel)">
          <v-btn
            block
            color="warning"
            variant="flat"
            prepend-icon="mdi-flash"
            :disabled="paused || numberOf(`strength${channel}`, 0) === 0"
            :data-shock="channel"
            @click="send(`shock${channel}`, true)"
          >
            Shock {{ channel }}
          </v-btn>
          <p class="text-caption text-medium-emphasis mt-1 mb-2">
            <template v-if="numberOf(`strength${channel}`, 0) === 0">Raise the {{ channel }} bar first: a shock uses its level.</template>
            <template v-else>Silent until pressed: half a second at the {{ channel }} level and frequency.</template>
          </p>
        </template>
        <v-select
          v-else
          :model-value="numberOf(`pattern${channel}`, 0)"
          :items="patterns"
          item-title="value"
          item-value="key"
          label="Pattern"
          density="compact"
          variant="outlined"
          hide-details
          class="mb-2"
          :data-pattern="channel"
          @update:model-value="(value) => send(`pattern${channel}`, value)"
        >
          <template #selection="{ item }">
            <span class="d-flex align-center ga-2">
              <PatternPreview
                :name="String(item.title)"
                :playing="!paused && numberOf(`strength${channel}`, 0) > 0"
              />
              {{ item.title }}
            </span>
          </template>
          <template #item="{ item, props: itemProps }">
            <v-list-item v-bind="itemProps" :data-pattern-item="item.title">
              <template #append>
                <PatternPreview :name="String(item.title)" />
              </template>
            </v-list-item>
          </template>
        </v-select>

        <div class="text-body-2">
          Frequency
          <span class="text-medium-emphasis" :data-frequency-note="channel">
            {{ patternSetsFrequency(channel) ? '(set by the pattern)' : `(${numberOf(`frequency${channel}`, 0)} Hz)` }}
          </span>
        </div>
        <v-slider
          :model-value="numberOf(`frequency${channel}`, 1)"
          :min="range(`frequency${channel}`)?.min ?? 1"
          :max="range(`frequency${channel}`)?.max ?? 100"
          :step="1"
          color="primary"
          density="compact"
          hide-details
          :disabled="patternSetsFrequency(channel)"
          :aria-label="`Channel ${channel} frequency`"
          @update:model-value="(value) => setLevel(`frequency${channel}`, value)"
        >
          <template #prepend>
            <v-btn icon="mdi-minus" size="x-small" variant="text" :disabled="patternSetsFrequency(channel)" :aria-label="`${channel} frequency: one less`" @click="stepFrequency(channel, -1)" />
          </template>
          <template #append>
            <v-btn icon="mdi-plus" size="x-small" variant="text" :disabled="patternSetsFrequency(channel)" :aria-label="`${channel} frequency: one more`" @click="stepFrequency(channel, 1)" />
          </template>
        </v-slider>
      </div>

      <CommunityPatternControl :device="device" />

      <v-btn
        block
        class="mt-3"
        :variant="editingLimits ? 'flat' : 'tonal'"
        :color="editingLimits ? 'warning' : undefined"
        :prepend-icon="editingLimits ? 'mdi-lock-open-variant' : 'mdi-lock'"
        data-coyote-limits
        @click="editingLimits = !editingLimits"
      >
        {{ editingLimits ? 'Done' : 'Change limits' }}
      </v-btn>
      <p v-if="editingLimits" class="text-caption text-medium-emphasis mt-1">
        The bars now move the limits (orange line). Intensity cannot go above them.
      </p>
    </div>
  </div>

  <DeviceBatteryFooter :level="device.attributes.battery?.value" />
</template>

<style scoped>
.coyote {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.coyote__bars > * {
  max-width: 80px;
}

.coyote__bars {
  display: flex;
  gap: 12px;
  /* Centred when the side panel has dropped under them */
  flex: 1 0 150px;
  justify-content: center;
}

.coyote__channel {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  padding-top: 8px;
  margin-bottom: 8px;
}

.coyote__side {
  /* Next to the bars when there is room, under them on a narrow card */
  flex: 1 1 170px;
  min-width: 0;
}
</style>
