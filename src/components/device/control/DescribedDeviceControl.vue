<script setup lang="ts">
import { computed, provide, ref } from 'vue';
import { useRequiredSocketIO } from '@/plugins/vueSocketIOClient';
import type Device from '@/model/devices/Device';
import type { DeviceAttribute, IntRangeDeviceAttribute } from '@/model/devices/Device';
import DeviceCommunicator from '@/helper/DeviceCommunicator';
import { useDeviceCardsStore } from '@/stores/deviceCards';
import CardBlocks from '@/components/device/CardBlocks.vue';
import CommunityPatternControl from '@/components/device/CommunityPatternControl.vue';
import DeviceBatteryFooter from '@/components/device/DeviceBatteryFooter.vue';
import LevelBar from '@/components/device/LevelBar.vue';

// The card of a device whose integration describes it (see model/deviceCard.ts): nothing here
// knows about any device in particular.
interface Props {
  device: Device<Record<string, DeviceAttribute>>;
}

const props = defineProps<Props>();
const io = useRequiredSocketIO();
const deviceComm = new DeviceCommunicator(props.device, io);
const card = computed(() => useDeviceCardsStore().cardOf(props.device.type) ?? {});

const numberOf = (name: string, fallback: number) => {
  const value = props.device.attributes[name]?.value;

  return typeof value === 'number' ? value : fallback;
};
const maxOf = (name: string) => (props.device.attributes[name] as IntRangeDeviceAttribute | undefined)?.max ?? 100;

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

function zero(names: string[]): void {
  for (const name of names) {
    window.clearTimeout(pending.get(name));
    send(name, 0);
  }
}

provide('describedCard', {
  send,
  setLevel,
  zero,
  get previews() {
    return card.value.previews ?? {};
  },
});

const bars = computed(() => (Array.isArray(card.value.levels?.bars) ? card.value.levels.bars : [])
  .filter((bar) => typeof bar?.value === 'string' && props.device.attributes[bar.value] !== undefined));
const hasLimits = computed(() => bars.value.some((bar) => typeof bar.limit === 'string' && props.device.attributes[bar.limit] !== undefined));
// The limits are rarely touched and must not move by accident: they only do while unlocked
const editingLimits = ref(false);
const limitOf = (bar: { value: string; limit?: string }) => (typeof bar.limit === 'string' && props.device.attributes[bar.limit] !== undefined
  ? numberOf(bar.limit, maxOf(bar.value))
  : null);
</script>

<template>
  <div :class="bars.length > 0 ? 'described' : undefined" :data-described-card="device.type">
    <div v-if="bars.length > 0" class="described__bars">
      <LevelBar
        v-for="bar in bars"
        :key="bar.value"
        :label="typeof bar.label === 'string' ? bar.label : bar.value"
        :value="numberOf(bar.value, 0)"
        :limit="limitOf(bar) ?? maxOf(bar.value)"
        :max="maxOf(bar.value)"
        :show-limit="limitOf(bar) !== null"
        :editing-limit="editingLimits && limitOf(bar) !== null"
        :data-level="bar.value"
        @update:value="(value) => setLevel(bar.value, value)"
        @update:limit="(value) => bar.limit !== undefined && setLevel(bar.limit, value)"
      />
    </div>

    <div :class="bars.length > 0 ? 'described__side' : undefined">
      <CardBlocks :device="device" :blocks="card.body" />

      <CommunityPatternControl :device="device" />

      <template v-if="hasLimits">
        <v-btn
          block
          class="mt-3"
          :variant="editingLimits ? 'flat' : 'tonal'"
          :color="editingLimits ? 'warning' : undefined"
          :prepend-icon="editingLimits ? 'mdi-lock-open-variant' : 'mdi-lock'"
          data-card-limits
          @click="editingLimits = !editingLimits"
        >
          {{ editingLimits ? 'Done' : 'Change limits' }}
        </v-btn>
        <p v-if="editingLimits" class="text-caption text-medium-emphasis mt-1">
          The bars now move the limits (orange line). Levels cannot go above them.
        </p>
      </template>
    </div>
  </div>

  <DeviceBatteryFooter v-if="typeof card.battery === 'string'" :level="device.attributes[card.battery]?.value" />
</template>

<style scoped>
.described {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.described__bars > * {
  max-width: 80px;
}

.described__bars {
  display: flex;
  gap: 12px;
  /* Centred when the side panel has dropped under them */
  flex: 1 0 150px;
  justify-content: center;
}

.described__side {
  /* Next to the bars when there is room, under them on a narrow card */
  flex: 1 1 170px;
  min-width: 0;
}
</style>
