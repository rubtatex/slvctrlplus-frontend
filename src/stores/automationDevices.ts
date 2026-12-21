import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { apiFetch } from '@/utils/apiFetch';
import { useDevicesStore } from '@/stores/devices';
import type { AutomationDevice } from '@/automation/rules/model';

const SEEN_KEY = 'automationDevicesSeen';

/**
 * What automations can do with each device. Devices seen earlier are remembered by the browser,
 * so that rules can still be edited while a device is off.
 */
export const useAutomationDevicesStore = defineStore('automationDevices', () => {
  const devicesStore = useDevicesStore();
  const connected = ref<AutomationDevice[]>([]);
  const seen = ref<Record<string, AutomationDevice>>({});
  // The server is older than this page and cannot run rules
  const unsupported = ref(false);

  try {
    seen.value = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}');
  } catch {
    seen.value = {};
  }

  async function refresh(): Promise<void> {
    try {
      const response = await apiFetch('/automation/devices');
      unsupported.value = response.status === 404;
      if (!response.ok) return;

      connected.value = ((await response.json()) as { items: AutomationDevice[] }).items;
      seen.value = { ...seen.value, ...Object.fromEntries(connected.value.map((device) => [device.id, device])) };
      localStorage.setItem(SEEN_KEY, JSON.stringify(seen.value));
    } catch {
      // Server out of reach: what is known so far stays usable
    }
  }

  // Some devices gain and lose attributes while in use, and what can be done with them follows
  const signature = computed(() => devicesStore.deviceList
    .map((device) => [device.deviceId, device.deviceName, ...Object.keys(device.attributes ?? {})].join())
    .join(';'));

  watch(signature, () => void refresh());

  const isConnected = (id: string): boolean => connected.value.some((device) => device.id === id);
  const find = (id: string): AutomationDevice | undefined =>
    connected.value.find((device) => device.id === id) ?? seen.value[id];

  return { connected, seen, unsupported, refresh, isConnected, find };
});
