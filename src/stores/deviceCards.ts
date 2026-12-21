import { defineStore } from 'pinia';
import { ref } from 'vue';
import { apiFetch } from '@/utils/apiFetch';
import { asCard } from '@/model/deviceCard';
import type { DeviceCardDescription } from '@/model/deviceCard';

const RETRY_MS = 5000;

// The cards that integrations installed on the server describe for their devices, by device type
export const useDeviceCardsStore = defineStore('deviceCards', () => {
  const cards = ref<Record<string, DeviceCardDescription>>({});
  let loading: Promise<void> | null = null;

  async function fetchCards(): Promise<boolean> {
    try {
      const response = await apiFetch('/device-sources');
      if (!response.ok) {
        return false;
      }

      const report = await response.json() as { integrations?: { devices?: { model?: unknown; card?: unknown }[] }[] };
      const found: Record<string, DeviceCardDescription> = {};

      for (const integration of report.integrations ?? []) {
        for (const device of integration.devices ?? []) {
          const card = asCard(device.card);

          if (typeof device.model === 'string' && card !== null) {
            found[device.model] = card;
          }
        }
      }

      cards.value = found;

      return true;
    } catch {
      // Server out of reach or too old: devices keep their usual cards
      return false;
    }
  }

  /** Loads the cards once; views that show devices call it when they open. */
  function load(): Promise<void> {
    loading ??= fetchCards().then((loaded) => {
      if (!loaded) {
        // Tried again in a while by whoever asks next, not at every redraw
        window.setTimeout(() => { loading = null; }, RETRY_MS);
      }
    });

    return loading;
  }

  const cardOf = (deviceType: string): DeviceCardDescription | undefined => cards.value[deviceType];

  return { cards, load, cardOf };
});
