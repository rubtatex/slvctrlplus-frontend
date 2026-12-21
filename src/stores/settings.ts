import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { apiFetch } from '@/utils/apiFetch';

export type ThemePreference = 'dark' | 'light' | 'auto';

export type ServerDeviceSource = {
  id: string;
  type: string;
  config: Record<string, unknown>;
  enabled?: boolean;
};

export type ServerKnownDevice = {
  id: string;
  serialNo?: string;
  name: string;
  type: string;
  source: string;
  config?: Record<string, unknown>;
  enabled?: boolean;
};

export type CommunityIntegration = {
  id: string;
  url: string;
  title: string;
  description: string;
  author: string;
  sourceType: string;
  // From the project's own slvctrlplus.json, when it has one
  // 'virtual' for helpers that need no hardware; devices when left out
  kind?: 'devices' | 'virtual';
  version?: string;
  icon?: string; // SVG markup
  guideUrl?: string;
  license?: string;
  keywords?: string[];
  // The devices the project supports
  devices?: CommunityDevice[];
};

export type CommunityDevice = {
  name: string;
  description?: string;
  // What the device reports about itself once connected: its model for a SlvCtrl+ component,
  // (part of) its name for a Buttplug.io toy
  model?: string;
  // Set when this device connects through another protocol than the project's: the same
  // device name can exist for several protocols, each is recognised through its own
  sourceType?: string;
  guideUrl?: string;
  keywords?: string[];
};

export type ServerSettings = {
  knownDevices: Record<string, ServerKnownDevice>;
  deviceSources: Record<string, ServerDeviceSource>;
  communityIntegrations?: CommunityIntegration[];
  // Anything a newer server stores that this frontend does not know about is kept as is
  [key: string]: unknown;
};

export type DeviceSourceState = 'running' | 'starting' | 'disabled' | 'unsupported' | 'error';

export type DeviceSourceStatus = {
  id: string;
  type: string;
  state: DeviceSourceState;
  error: string | null;
  // Something a running integration depends on is missing. Absent with older servers.
  warning?: string | null;
  // What a running integration is still busy with before it works. Absent with older servers.
  activity?: string | null;
};

// An integration installed on the machine running the server (a folder with a slvctrlplus.json)
export type InstalledIntegration = {
  id: string;
  // 'virtual' for helpers that need no hardware. Absent with older servers: devices.
  kind?: 'devices' | 'virtual';
  name: string;
  version: string | null;
  description: string | null;
  author: string | null;
  license: string | null;
  icon: string | null; // SVG markup
  guideUrl: string | null;
  connection: 'usb' | 'bluetooth' | 'network' | null;
  keywords: string[];
  devices: { name: string; description?: string; model?: string; guideUrl?: string; keywords?: string[] }[];
  // The connection type it adds to the server, once loaded; null when it adds none
  provider: string | null;
  // Where its own routes are served, when it has some. Absent with older servers.
  routes?: string | null;
  // What it needs beyond the server itself. Absent with older servers.
  requires?: string[];
  // Why the server could not load it
  error: string | null;
};

export type DeviceSourcesReport = {
  supportedTypes: string[];
  // Integrations installed next to the server. Absent with older servers.
  integrations?: InstalledIntegration[];
  sources: DeviceSourceStatus[];
  // Checks of virtual devices that need a program on the server (Piper). Absent with older servers.
  devices?: { id: string; warning: string | null }[];
  // Missing with servers that do not report it; adapterState is null while Bluetooth is unused
  bluetooth?: { adapterState: string | null };
  // The Buttplug.io server the machine can run by itself. Absent with older servers.
  intifaceEngine?: { state: string; available: boolean; canInstall: boolean };
};

type ValidationErrors = {
  message: string;
  errors: ValidationError[];
}

type ValidationError = {
    message: string;
    instancePath: string;
    schemaPath: string;
    keyword: string;
}

export const useSettingsStore = defineStore('serverSettings', () => {
  // state as refs
  // What the user picked, remembered by this browser. 'auto' follows the device's own setting.
  const themePreferenceStorageKey = 'themePreference';
  const themePreference = ref<ThemePreference>(readThemePreference());
  const systemPrefersDark = ref(true);

  function readThemePreference(): ThemePreference {
    try {
      const stored = localStorage.getItem(themePreferenceStorageKey);
      return stored === 'light' || stored === 'auto' ? stored : 'dark';
    } catch {
      return 'dark';
    }
  }

  if (typeof window.matchMedia === 'function') {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    systemPrefersDark.value = query.matches;
    // Follows the device live, for example when it switches to dark at night
    query.addEventListener('change', (event) => { systemPrefersDark.value = event.matches; });
  }

  watch(themePreference, (preference) => {
    try {
      localStorage.setItem(themePreferenceStorageKey, preference);
    } catch {
      // Private browsing: the choice still applies until the page is closed
    }
  });

  // The theme actually shown
  const theme = computed<'dark' | 'light'>(() => {
    if (themePreference.value === 'auto') {
      return systemPrefersDark.value ? 'dark' : 'light';
    }

    return themePreference.value;
  });
  const serverSettings = ref('');
  const validationErrors = ref<ValidationErrors|null>(null);

  // actions
  async function init() {
    await getServerSettings();
  }

  async function saveServerSettings(): Promise<void> {
    const response = await apiFetch(`/settings`, {
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      method: 'PUT',
      body: serverSettings.value,
    });
    if (response.status !== 200) {
      if (response.status === 400) {
        validationErrors.value = await response.json();
      }
      throw new Error(`Could not save server settings: ${response.statusText}`);
    }

    validationErrors.value = null;
    serverSettings.value = await response.text();
  }

  async function getServerSettings(): Promise<void> {
    const response = await apiFetch(`/settings`);
    if (response.status !== 200) {
      throw new Error(`Could not get settings from server: ${response.statusText}`);
    }
    serverSettings.value = await response.text();
  }

  // Parsed view of the server settings, null while not loaded or not valid JSON
  const parsedServerSettings = computed<ServerSettings | null>(() => {
    try {
      const parsed = JSON.parse(serverSettings.value);
      return {
        ...parsed,
        knownDevices: parsed.knownDevices ?? {},
        deviceSources: parsed.deviceSources ?? {},
      };
    } catch {
      return null;
    }
  });

  // Applies a change to a copy of the current server settings and saves it
  async function updateServerSettings(mutate: (settings: ServerSettings) => void): Promise<void> {
    if (parsedServerSettings.value === null) {
      throw new Error('Server settings are not loaded');
    }

    const previous = serverSettings.value;
    const next: ServerSettings = JSON.parse(JSON.stringify(parsedServerSettings.value));
    mutate(next);
    serverSettings.value = JSON.stringify(next, null, 2);

    try {
      await saveServerSettings();
    } catch (e) {
      serverSettings.value = previous;
      throw e;
    }
  }

  // What the server really runs. Stays null with servers too old to report it.
  const deviceSourcesReport = ref<DeviceSourcesReport | null>(null);
  const deviceSourcesReportAvailable = ref<boolean | null>(null);

  async function fetchDeviceSourcesReport(): Promise<DeviceSourcesReport | null> {
    try {
      const response = await apiFetch(`/device-sources`);
      if (response.status !== 200) {
        deviceSourcesReport.value = null;
        deviceSourcesReportAvailable.value = false;
        return null;
      }

      deviceSourcesReport.value = await response.json();
      deviceSourcesReportAvailable.value = true;
    } catch {
      // Server unreachable: keep what we had, the connection overlay already tells the user
    }

    return deviceSourcesReport.value;
  }

  // return state and actions
  // Asks the server to download the Intiface engine; progress then shows in the report
  async function installIntifaceEngine(): Promise<boolean> {
    try {
      return (await apiFetch(`/intiface-engine/install`, { method: 'POST' })).ok;
    } catch {
      return false;
    }
  }

  // Asks a running integration to look for devices right now
  async function scanDeviceSource(id: string): Promise<boolean> {
    try {
      return (await apiFetch(`/device-sources/${encodeURIComponent(id)}/scan`, { method: 'POST' })).ok;
    } catch {
      return false;
    }
  }

  return {
    deviceSourcesReport,
    deviceSourcesReportAvailable,
    fetchDeviceSourcesReport,
    installIntifaceEngine,
    scanDeviceSource,
    parsedServerSettings,
    updateServerSettings,
    theme,
    themePreference,
    serverSettings,
    validationErrors,
    init,
    saveServerSettings,
    getServerSettings,
  };
});
