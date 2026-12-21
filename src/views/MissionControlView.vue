<script setup lang="ts">
import { computed, ref } from 'vue';
import { storeToRefs } from 'pinia';
import { useDisplay } from 'vuetify';
import type Device from '@/model/devices/Device';
import LoadingState from '@/components/LoadingState.vue';
import { useDevicesStore } from '@/stores/devices';
import EmptyState from '@/components/EmptyState.vue';
import DeviceCard from '@/components/device/DeviceCard.vue';
import { isSensorOnly } from '@/utils/sensorDevices';

const devicesStore = useDevicesStore();
const { devicesLoaded, deviceList: connectedDevices } = storeToRefs(devicesStore);
// Sensors have nothing to control: they are on the Devices page instead
const deviceList = computed(() => connectedDevices.value.filter((device) => !isSensorOnly(device)));

// --- Card order ---
// Devices arrive in the order they connect, which changes at every start. Cards are shown in
// the order the user chose, kept in this browser; devices never placed go last, by name.
const ORDER_KEY = 'missionControlOrder';

function storedOrder(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(ORDER_KEY) ?? '[]');

    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

const order = ref<string[]>(storedOrder());
const arranging = ref(false);
const dragged = ref<string | null>(null);

const orderedDevices = computed(() => {
  const rank = (id: string): number => {
    const position = order.value.indexOf(id);

    return position === -1 ? Number.MAX_SAFE_INTEGER : position;
  };

  return [...deviceList.value].sort((a, b) =>
    rank(a.deviceId) - rank(b.deviceId) || a.deviceName.localeCompare(b.deviceName));
});

// Devices that are switched off keep their place: the cards on screen are moved inside the
// stored order, the others stay where they were
function saveOrder(visible: string[]): void {
  const hidden = order.value.filter((id) => !visible.includes(id));

  order.value = [...visible, ...hidden];
  localStorage.setItem(ORDER_KEY, JSON.stringify(order.value));
}

function move(id: string, to: number): void {
  const ids = orderedDevices.value.map((device) => device.deviceId);
  const from = ids.indexOf(id);

  if (from === -1 || to < 0 || to >= ids.length || from === to) {
    return;
  }

  ids.splice(to, 0, ...ids.splice(from, 1));
  saveOrder(ids);
}

function onDragStart(event: DragEvent, id: string): void {
  dragged.value = id;
  // Firefox only starts a drag that carries data
  event.dataTransfer?.setData('text/plain', id);
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
  }
}

// The card moves as soon as it is dragged over another one, so the result is seen before dropping
function onDragEnter(index: number): void {
  if (dragged.value !== null) {
    move(dragged.value, index);
  }
}

// Cards are dealt left to right into columns, so the first row reads 1, 2, 3… A plain CSS
// column layout would fill the first column top to bottom before starting the second.
const { width } = useDisplay();
const WIDE = 1264;
const MEDIUM = 960;
const NARROW = 600;

const columnCount = computed(() => {
  if (width.value > WIDE) {
    return 4;
  }
  if (width.value > MEDIUM) {
    return 3;
  }

  return width.value > NARROW ? 2 : 1;
});

const columns = computed(() => {
  const dealt = Array.from({ length: columnCount.value }, () => [] as { device: Device; index: number }[]);

  orderedDevices.value.forEach((device, index) => dealt[index % columnCount.value]!.push({ device, index }));

  return dealt;
});

function resetOrder(): void {
  order.value = [];
  localStorage.removeItem(ORDER_KEY);
}
</script>

<template>
  <v-container
    v-if="devicesLoaded"
    fluid
    class="px-sm-6 d-flex align-start flex-column fill-height"
  >
    <div class="d-flex align-center flex-wrap w-100 py-4 flex-shrink-0 flex-grow-0">
      <h2 class="text-h4 text-grey-darken-1">Mission control</h2>
      <v-spacer />
      <v-btn
        v-if="arranging && order.length > 0"
        variant="text"
        class="mr-2"
        data-reset-order
        @click="resetOrder"
      >
        Sort by name
      </v-btn>
      <v-btn
        v-if="deviceList.length > 1"
        :variant="arranging ? 'flat' : 'tonal'"
        :color="arranging ? 'primary' : undefined"
        :prepend-icon="arranging ? 'mdi-check' : 'mdi-drag-variant'"
        data-arrange
        @click="arranging = !arranging"
      >
        {{ arranging ? 'Done' : 'Arrange' }}
      </v-btn>
    </div>
    <p v-if="arranging" class="text-body-2 text-medium-emphasis mb-2">
      Drag a card to move it, or use its arrows. The order is kept in this browser.
    </p>
    <v-container fluid class="pa-0 flex-shrink-0 flex-grow-1">
      <v-container v-if="deviceList.length > 0" fluid grid-list-md class="px-0">
        <div class="masonry">
          <div v-for="(column, columnIndex) in columns" :key="columnIndex" class="masonry-column">
          <v-sheet
            class="masonry-item"
            :class="{ 'masonry-item--arranging': arranging, 'masonry-item--dragged': dragged === device.deviceId }"
            v-for="{ device, index } in column"
            :key="device.deviceId"
            :draggable="arranging"
            :data-card="device.deviceName"
            @dragstart="onDragStart($event, device.deviceId)"
            @dragenter.prevent="onDragEnter(index)"
            @dragover.prevent
            @drop.prevent
            @dragend="dragged = null"
          >
            <div v-if="arranging" class="d-flex align-center px-2 py-1 arrange-bar">
              <v-icon icon="mdi-drag" class="mr-1" />
              <span class="text-caption text-medium-emphasis">{{ index + 1 }} / {{ orderedDevices.length }}</span>
              <v-spacer />
              <v-btn
                icon="mdi-arrow-up"
                size="small"
                variant="text"
                :disabled="index === 0"
                :aria-label="`Move ${device.deviceName} earlier`"
                data-move-earlier
                @click="move(device.deviceId, index - 1)"
              />
              <v-btn
                icon="mdi-arrow-down"
                size="small"
                variant="text"
                :disabled="index === orderedDevices.length - 1"
                :aria-label="`Move ${device.deviceName} later`"
                data-move-later
                @click="move(device.deviceId, index + 1)"
              />
            </div>
            <DeviceCard :device="device" :render-popup-link="true" />
          </v-sheet>
          </div>
        </div>
      </v-container>
      <EmptyState
        v-else
        msg="Currently no connected devices"
        icon="mdi-emoticon-sad-outline"
      />
    </v-container>
  </v-container>
  <LoadingState v-else msg="Loading connected devices" />
</template>

<style scoped>
.masonry {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
  width: 100%;
}

.masonry-column {
  flex: 1 1 0;
  min-width: 0;
}

.masonry-item--arranging {
  cursor: grab;
  outline: 1px dashed rgba(var(--v-theme-primary), 0.6);
}

.masonry-item--dragged {
  opacity: 0.4;
}

.arrange-bar {
  background: rgba(var(--v-theme-primary), 0.12);
}

.masonry-item {
  margin-bottom: 1rem;
  width: 100%;
}
</style>
