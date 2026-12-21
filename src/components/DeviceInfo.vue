<script setup lang="ts">
import type Device from '@/model/devices/Device';
import type { DeviceAttribute, ListDeviceAttribute } from '@/model/devices/Device';
import DeviceIcon from './icons/DeviceIcon.vue';
import { computed, nextTick, ref } from 'vue';
import { apiFetch } from '@/utils/apiFetch';
import { useDevicesStore } from '@/stores/devices';
import { useRequiredSocketIO } from '@/plugins/vueSocketIOClient';
import DeviceCommunicator from '@/helper/DeviceCommunicator';
import { isOnDevicesPage, isSensorOnly } from '@/utils/sensorDevices';
import { isBoolDeviceAttribute, isListDeviceAttribute } from '@/utils/utils';

interface Props {
  device: Device;
}

const props = defineProps<Props>();

const lastRefreshed = computed<string>((): string => {
  return props.device.lastRefresh
    ? new Date(props.device.lastRefresh).toISOString()
    : 'n/a';
});

const deviceTypeModel = computed<string>((): string => {
  return `${props.device.type} ${
    props.device.type === 'slvCtrlPlus' ? ` (model: ${props.device.deviceModel})` : ''
  }`;
});

// What Buttplug.io tells about the device: sent by the server for its devices only
type ButtplugDetails = {
  name: string;
  displayName: string | null;
  index: number;
  messageTimingGap: number | null;
  actuators: { type: string; description: string; steps: number; index: number }[];
  sensors: { type: string; description: string; ranges: number[][]; index: number }[];
};

const details = computed(() => {
  const info = (props.device as { buttplug?: ButtplugDetails }).buttplug;

  if (info === undefined) {
    return [];
  }

  const named = (type: string, description: string): string => description.trim() !== '' ? `${type} (${description.trim()})` : type;
  const rows = [
    { label: 'Model', value: info.name },
    ...(info.displayName !== null && info.displayName !== '' ? [{ label: 'Custom name', value: info.displayName }] : []),
    ...info.actuators.map((actuator) => ({
      label: 'Feature',
      value: `${named(actuator.type, actuator.description)}, ${actuator.steps} levels`,
    })),
    ...info.sensors.map((sensor) => ({
      label: 'Sensor',
      value: named(sensor.type, sensor.description)
        + sensor.ranges.map((range) => `, ${range.join(' to ')}`).join(''),
    })),
    ...(info.messageTimingGap !== null ? [{ label: 'Fastest update', value: `every ${info.messageTimingGap} ms` }] : []),
    { label: 'Intiface number', value: String(info.index) },
  ];

  return rows;
});

// A sensor has no card in Mission Control: what it reports is shown here, live
const io = useRequiredSocketIO();
const deviceComm = new DeviceCommunicator(props.device, io);

const attributes = computed(() => Object.values(props.device.attributes)
  .filter((attribute): attribute is DeviceAttribute => attribute !== undefined)
  .filter((attribute) => isOnDevicesPage(props.device, attribute.name)));

const readings = computed(() => {
  return attributes.value
    .filter((attribute) => attribute.modifier === 'ro')
    .map((attribute) => {
      const { value } = attribute;
      const unit = 'uom' in attribute && typeof attribute.uom === 'string' ? attribute.uom : '';
      let text = '–';

      if (typeof value === 'boolean') {
        text = value ? 'Yes' : 'No';
      } else if (value !== undefined && value !== '') {
        text = `${value}${unit === '' || unit === '°' || unit === '%' ? unit : ` ${unit}`}`;
      }

      return { name: attribute.name, label: attribute.label ?? attribute.name, text };
    });
});

// The few things a sensor lets you set, such as the colour of its light
const settings = computed(() => attributes.value
  .filter((attribute) => attribute.modifier !== 'ro')
  .filter((attribute): attribute is ListDeviceAttribute<number | string, number | string> => isListDeviceAttribute(attribute)));

// On/off settings, and actions: an action is a switch that can only be written
const switches = computed(() => attributes.value.filter((attribute) => attribute.modifier === 'rw' && isBoolDeviceAttribute(attribute)));
const actions = computed(() => attributes.value.filter((attribute) => attribute.modifier === 'wo' && isBoolDeviceAttribute(attribute)));
const sectionTitle = computed(() => (isSensorOnly(props.device) ? 'Live readings' : 'Set-up and readings'));

function setSetting(name: string, value: string | number | boolean | null): void {
  deviceComm.setAttribute(name, value as never);
}

// --- Renaming ---
const NAME_MAX_LENGTH = 60;
const devicesStore = useDevicesStore();
const renaming = ref(false);
const saving = ref(false);
const newName = ref('');
const renameError = ref<string | null>(null);
// Set when the server could not keep the name for next time (a device it does not remember)
const notKept = ref(false);
const nameField = ref<{ focus: () => void; select: () => void } | null>(null);

async function startRenaming(): Promise<void> {
  newName.value = props.device.deviceName;
  renameError.value = null;
  renaming.value = true;
  await nextTick();
  nameField.value?.focus();
  nameField.value?.select();
}

async function saveName(): Promise<void> {
  const name = newName.value.trim();

  if (name === '') {
    renameError.value = 'A name is needed';
    return;
  }
  if (name === props.device.deviceName) {
    renaming.value = false;
    return;
  }

  saving.value = true;
  renameError.value = null;
  try {
    const response = await apiFetch(`/device/${props.device.deviceId}/name`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });

    if (!response.ok) {
      renameError.value = response.status === 404
        ? 'The server does not know this way of renaming: update or restart it'
        : 'The server refused this name';
      return;
    }

    const result = await response.json() as { name: string; remembered: boolean };
    // Shown at once; the server also announces the new name to every open page
    const device = devicesStore.devices[props.device.deviceId];
    if (device) {
      device.deviceName = result.name;
    }
    notKept.value = !result.remembered;
    renaming.value = false;
  } catch {
    renameError.value = 'The server could not be reached';
  } finally {
    saving.value = false;
  }
}

function formatFwVersion(fwVersion: string|number): string {
  fwVersion = String(fwVersion);

  if (!fwVersion.match(/^\d{5,}$/)) {
    return fwVersion;
  }

  const bugfix = Number(fwVersion.slice(-2));
  const minor = Number(fwVersion.slice(-4, -2));
  const major = Number(fwVersion.slice(0, -4));

  return `${major}.${minor}.${bugfix}`;
}

function isStringOrNumber(val: unknown): val is string | number {
  return typeof val === 'string' || typeof val === 'number';
}
</script>

<template>
  <v-card class="rounded-sm">
    <v-card-title v-if="!renaming" class="d-flex align-center">
      <DeviceIcon :device="device" class="icon" />
      <span class="text-truncate" data-device-name>{{ device.deviceName }}</span>
      <v-spacer />
      <v-btn
        icon="mdi-pencil"
        size="small"
        variant="text"
        :aria-label="`Rename ${device.deviceName}`"
        data-rename
        @click="startRenaming"
      />
    </v-card-title>
    <v-card-title v-else>
      <v-form class="d-flex align-center ga-1" @submit.prevent="saveName">
        <v-text-field
          ref="nameField"
          v-model="newName"
          label="Name"
          density="compact"
          variant="outlined"
          :maxlength="NAME_MAX_LENGTH"
          :error-messages="renameError ?? undefined"
          :hide-details="renameError === null"
          :disabled="saving"
          data-rename-field
          @keydown.esc="renaming = false"
        />
        <v-btn icon="mdi-check" size="small" variant="text" color="primary" type="submit" :loading="saving" aria-label="Save the name" data-rename-save />
        <v-btn icon="mdi-close" size="small" variant="text" :disabled="saving" aria-label="Cancel" @click="renaming = false" />
      </v-form>
    </v-card-title>
    <v-alert v-if="notKept" type="info" variant="tonal" density="compact" class="ma-2" closable data-rename-not-kept @click:close="notKept = false">
      Renamed until this device disconnects: the server does not remember it, so the name cannot be kept.
    </v-alert>
    <v-divider></v-divider>
    <v-card-text class="pa-0">
      <v-list>
        <v-list-item>
          <v-list-item-title>ID</v-list-item-title>
          <v-list-item-subtitle>{{ device.deviceId }}</v-list-item-subtitle>
        </v-list-item>
        <v-list-item>
          <v-list-item-title>Type</v-list-item-title>
          <v-list-item-subtitle>{{ deviceTypeModel }}</v-list-item-subtitle>
        </v-list-item>
        <v-list-item v-if="'fwVersion' in props.device && isStringOrNumber(props.device.fwVersion)">
          <v-list-item-title>Firmware</v-list-item-title>
          <v-list-item-subtitle>{{
            formatFwVersion(props.device.fwVersion)
          }}</v-list-item-subtitle>
        </v-list-item>
        <v-list-item v-if="'rssi' in props.device">
          <v-list-item-title>Signal strength</v-list-item-title>
          <v-list-item-subtitle>{{props.device.rssi}}</v-list-item-subtitle>
        </v-list-item>
        <v-list-item v-for="(row, index) in details" :key="index" data-buttplug-detail>
          <v-list-item-title>{{ row.label }}</v-list-item-title>
          <v-list-item-subtitle>{{ row.value }}</v-list-item-subtitle>
        </v-list-item>
        <v-list-item>
          <v-list-item-title>Connected since</v-list-item-title>
          <v-list-item-subtitle>{{
            new Date(props.device.connectedSince).toISOString()
          }}</v-list-item-subtitle>
        </v-list-item>
        <v-list-item>
          <v-list-item-title>Last refresh</v-list-item-title>
          <v-list-item-subtitle>{{ lastRefreshed }}</v-list-item-subtitle>
        </v-list-item>
      </v-list>
      <template v-if="attributes.length > 0">
        <v-divider />
        <div class="px-4 pt-3 text-overline">{{ sectionTitle }}</div>
        <v-table v-if="readings.length > 0" density="compact" class="px-2 pb-2" data-readings>
          <tbody>
            <tr v-for="reading in readings" :key="reading.name" :data-reading="reading.name">
              <td>
                {{ reading.label }}
                <span class="text-caption text-medium-emphasis ml-1">{{ reading.name }}</span>
              </td>
              <td class="text-right reading-value">{{ reading.text }}</td>
            </tr>
          </tbody>
        </v-table>
        <div v-for="setting in settings" :key="setting.name" class="px-4 pb-3">
          <v-select
            :model-value="setting.value"
            :items="setting.values"
            item-title="value"
            item-value="key"
            :label="setting.label ?? setting.name"
            density="compact"
            variant="outlined"
            hide-details
            :data-setting="setting.name"
            @update:model-value="(value) => setSetting(setting.name, value)"
          />
        </div>
        <div v-for="item in switches" :key="item.name" class="px-4">
          <v-switch
            :model-value="item.value === true"
            :label="item.label ?? item.name"
            color="primary"
            density="compact"
            hide-details
            :data-switch="item.name"
            @update:model-value="(value) => setSetting(item.name, value === true)"
          />
        </div>
        <div v-if="actions.length > 0" class="d-flex flex-wrap ga-2 px-4 py-3">
          <v-btn
            v-for="action in actions"
            :key="action.name"
            variant="tonal"
            size="small"
            :data-action="action.name"
            @click="setSetting(action.name, true)"
          >
            {{ action.label ?? action.name }}
          </v-btn>
        </div>
        <p class="px-4 pb-3 text-caption text-medium-emphasis">
          Not shown in Mission Control.
          <template v-if="readings.length > 0">In an automation, use the names in grey.</template>
        </p>
      </template>
    </v-card-text>
  </v-card>
</template>

<style scoped>
.reading-value {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.icon {
  width: 1em;
  margin: 0 0.25em 0 0;
}
</style>
