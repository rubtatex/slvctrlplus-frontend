<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useSettingsStore, type CommunityDevice, type CommunityIntegration, type DeviceSourceState } from '@/stores/settings';
import { useDevicesStore } from '@/stores/devices';
import { useAppStore } from '@/stores/app';
import LoadingState from '@/components/LoadingState.vue';
import {
  connectionLabels,
  integrationCatalog,
  VIRTUAL_SOURCE_TYPE,
  type IntegrationConnection,
  type IntegrationEntry,
} from '@/data/integrationCatalog';
import { generateUuid } from '@/utils/utils';
import { deviceCatalog, type DeviceEntry } from '@/data/deviceCatalog';

// 'attention': started, but something it depends on is missing on the server
type InstanceState = DeviceSourceState | 'notRunning' | 'unknown' | 'attention';

type Instance = {
  id: string;
  label: string;
  enabled: boolean;
  config: Record<string, unknown>;
  state: InstanceState;
  error: string | null;
};

type Badge = { label: string; color: string; icon: string };

const needsRestart: Badge = { label: 'Needs restart', color: 'warning', icon: 'mdi-restart-alert' };

// Added but not confirmed running by the server reads as "needs restart": restarting the server
// is what makes it pick the integration up, or shows the real problem in its log
const stateDisplay: Record<InstanceState, Badge> = {
  running: { label: 'Running', color: 'success', icon: 'mdi-check-circle' },
  starting: { label: 'Starting…', color: 'info', icon: 'mdi-timer-sand' },
  disabled: { label: 'Off', color: 'grey', icon: 'mdi-power-off' },
  unsupported: { label: 'Not on this server', color: 'error', icon: 'mdi-alert-circle' },
  error: needsRestart,
  notRunning: needsRestart,
  unknown: needsRestart,
  attention: { label: 'Check setup', color: 'warning', icon: 'mdi-alert' },
};

// One badge per card: the state that most needs attention wins
const statePriority: InstanceState[] = ['error', 'notRunning', 'unknown', 'unsupported', 'attention', 'starting', 'running', 'disabled'];

function cardBadge(entry: IntegrationEntry): Badge | null {
  const states = instancesOf(entry).map((instance) => instance.state);
  const state = statePriority.find((candidate) => states.includes(candidate));

  return state ? stateDisplay[state] : null;
}

const OFFICIAL_GITHUB_OWNER = 'slvctrlplus';

function isOfficialProject(item: CommunityIntegration): boolean {
  return item.id.toLowerCase().startsWith(`${OFFICIAL_GITHUB_OWNER}/`);
}

type FieldValue = string | number | boolean;

const settingsStore = useSettingsStore();
const appStore = useAppStore();
const devicesStore = useDevicesStore();
const { parsedServerSettings, serverSettings, deviceSourcesReport, deviceSourcesReportAvailable } = storeToRefs(settingsStore);

// ---- What the server really runs ----

let refreshTimer: number | undefined;

// The server applies settings in the background, so ask again while something is still starting
async function refreshStatus(attempt = 0): Promise<void> {
  window.clearTimeout(refreshTimer);
  const report = await settingsStore.fetchDeviceSourcesReport();
  const stillStarting = report?.sources.some((source) => source.state === 'starting') ?? false;

  if (attempt < 10 && (stillStarting || attempt < 2)) {
    refreshTimer = window.setTimeout(() => void refreshStatus(attempt + 1), 1000);
  } else if (report !== null) {
    // Then keep a slow watch: a warning must go away by itself once the missing program is started
    refreshTimer = window.setTimeout(() => void refreshStatus(attempt), 5000);
  }
}

onMounted(() => void refreshStatus());
onBeforeUnmount(() => window.clearTimeout(refreshTimer));
// Also covers changes made from another browser or by editing the file on the server
watch(serverSettings, () => void refreshStatus());

function isSupported(entry: IntegrationEntry): boolean {
  const supportedTypes = deviceSourcesReport.value?.supportedTypes;
  const type = entry.kind === 'virtual' ? VIRTUAL_SOURCE_TYPE : entry.type;

  return supportedTypes === undefined || supportedTypes.includes(type);
}

function sourceStatus(id: string): { state: InstanceState; error: string | null } {
  const status = deviceSourcesReport.value?.sources.find((source) => source.id === id);

  if (!status) {
    return { state: 'unknown', error: null };
  }
  if (status.state === 'running' && status.activity) {
    return { state: 'starting', error: status.activity };
  }
  if (status.state === 'running' && status.warning) {
    return { state: 'attention', error: status.warning };
  }

  return { state: status.state, error: status.error };
}

function virtualStatus(id: string, enabled: boolean): { state: InstanceState; error: string | null } {
  if (!enabled) {
    return { state: 'disabled', error: null };
  }
  const warning = deviceSourcesReport.value?.devices?.find((device) => device.id === id)?.warning;
  if (warning) {
    return { state: 'attention', error: warning };
  }
  if (devicesStore.deviceList.some((device) => device.deviceId === id)) {
    return { state: 'running', error: null };
  }

  return { state: 'notRunning', error: 'The server did not start it. Check its settings, then the server log.' };
}

const filter = ref<IntegrationConnection | 'all'>('all');
const busy = ref(false);

const filters = computed(() => [
  { value: 'all' as const, label: 'All', icon: 'mdi-view-grid' },
  // Virtual tools have their own section, so only real ways to connect are offered
  ...Object.entries(connectionLabels).filter(([value]) => value !== 'virtual').map(([value, { label, icon }]) => ({
    value: value as IntegrationConnection,
    label,
    icon,
  })),
]);

// The page starts from what people own (devices), not from how the server talks to it.
// A card holds exactly one of the three kinds, as lists so one template can loop over them.
type Card = {
  key: string;
  title: string;
  devices: DeviceEntry[];
  entries: IntegrationEntry[];
  items: CommunityIntegration[];
};

type Section = { key: string; title: string; hint: string; cards: Card[]; collapsible: boolean };

const search = ref('');
// The connections are plumbing the device cards set up by themselves: shown on request
const showConnections = ref(false);

// --- Integrations installed on the server ---

// A folder next to the server can add a connection type and its devices: they join the two
// built-in lists, so the rest of the page treats them like any other device
const installedIntegrations = computed(() => deviceSourcesReport.value?.integrations ?? []);

const installedSteps: Record<string, string[]> = {
  bluetooth: [
    'The machine running the server needs a Bluetooth adapter.',
    'Turn the device on and keep it close to that machine. Close its phone app: a device only talks to one of them.',
    'It shows up under Devices once found.',
  ],
  usb: ['Plug the device into a USB port of the machine running the server.', 'It shows up under Devices after a few seconds.'],
  network: ['Turn the device on and put it on the same network as the server.', 'It shows up under Devices once found.'],
  virtual: ['Nothing to plug in: it shows up under Devices on its own.'],
};

const allIntegrations = computed<IntegrationEntry[]>(() => [
  ...integrationCatalog,
  ...installedIntegrations.value
    .filter((integration) => integration.provider !== null
      && !integrationCatalog.some((entry) => entry.kind === 'source' && entry.type === integration.provider))
    .map((integration): IntegrationEntry => ({
      kind: 'source',
      type: integration.provider!,
      title: integration.name,
      description: integration.description ?? 'An integration installed on this server.',
      icon: 'mdi-puzzle',
      official: false,
      connection: integration.kind === 'virtual' ? 'virtual' : integration.connection ?? 'network',
      multiple: false,
      fields: [],
      docUrl: integration.guideUrl ?? undefined,
    })),
]);

const allDevices = computed<DeviceEntry[]>(() => [
  ...deviceCatalog,
  ...installedIntegrations.value.flatMap((integration): DeviceEntry[] => {
    const virtual = integration.kind === 'virtual';
    const connection = virtual ? 'virtual' : integration.connection ?? 'network';
    // An integration that names no device still gets a card of its own
    const devices = integration.devices.length > 0 ? integration.devices : [{ name: integration.name }];

    return devices.map((device, index): DeviceEntry => ({
      id: `installed-${integration.id}-${index}`,
      name: integration.devices.length > 0 && !device.name.toLowerCase().includes(integration.name.toLowerCase())
        ? `${integration.name} ${device.name}`
        : device.name,
      maker: integration.name,
      description: device.description ?? integration.description ?? '',
      icon: 'mdi-puzzle',
      // Without a loaded provider the card stands for a connection this server does not have
      integration: integration.provider ?? `installed:${integration.id}`,
      // A virtual tool has no way to connect: its card only says "Virtual"
      ...(!virtual && { connection: integration.connection ?? 'network' }),
      deviceType: device.model,
      keywords: [integration.name, ...integration.keywords, ...(device.keywords ?? [])],
      steps: installedSteps[connection],
      docUrl: device.guideUrl ?? integration.guideUrl ?? undefined,
      installed: {
        integration: integration.name,
        version: integration.version ?? undefined,
        icon: integration.icon ?? undefined,
        error: integration.error ?? undefined,
        active: integration.error === null && integration.provider === null && (integration.routes ?? null) !== null,
        needsInternet: integration.requires?.includes('internet') ?? false,
        virtual,
      },
    }));
  }),
]);

function svgSource(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function integrationOf(type: string): IntegrationEntry | undefined {
  return allIntegrations.value.find((entry) => entry.kind === 'source' && entry.type === type);
}

const sections = computed<Section[]>(() => {
  const words = search.value.toLowerCase().split(/\s+/).filter((word) => word !== '');
  const found = (...texts: (string | undefined)[]) => {
    const haystack = texts.join(' ').toLowerCase();

    return words.every((word) => haystack.includes(word));
  };
  const matches = (connection: IntegrationConnection | undefined) =>
    filter.value === 'all' || connection === filter.value;
  const sorted = (cards: Card[]) => cards.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  const entryCards = (kind: IntegrationEntry['kind']) => sorted(allIntegrations.value
    .filter((entry) => entry.kind === kind && found(entry.title, entry.description)
      && (kind === 'virtual' ? filter.value === 'all' : matches(entry.connection)))
    .map((entry) => ({ key: `${entry.kind}-${entry.type}`, title: entry.title, devices: [], entries: [entry], items: [] })));

  const connectedFirst = (cards: Card[]) => [
    ...cards.filter((card) => card.devices.some(isConnected)),
    ...cards.filter((card) => !card.devices.some(isConnected)),
  ];

  return [
    {
      key: 'devices',
      title: 'Devices',
      hint: 'Find what you own and set it up. SlvCtrl+ turns on whatever it needs to talk to it.',
      collapsible: false,
      // What is plugged in right now comes first, the rest stays alphabetical
      cards: connectedFirst(sorted([
        ...allDevices.value
          .filter((device) => device.installed?.virtual !== true
            && (filter.value === 'all' || connectionsOf(device).some(matches))
            && found(device.name, device.maker, device.description, ...(device.keywords ?? []), ...(device.brands ?? [])))
          .map((device) => ({ key: `device-${device.id}`, title: device.name, devices: [device], entries: [], items: [] })),
        ...(parsedServerSettings.value?.communityIntegrations ?? [])
          .filter((item) => item.kind !== 'virtual' && matches(integrationOf(item.sourceType)?.connection)
            && found(item.title, item.author, item.description, ...(item.keywords ?? []),
              ...(item.devices ?? []).flatMap((device) => [device.name, device.description, ...(device.keywords ?? [])])))
          .map((item) => ({ key: `community-${item.id}`, title: item.title, devices: [], entries: [], items: [item] })),
      ])),
    },
    {
      key: 'tools',
      title: 'Virtual tools',
      hint: 'No hardware needed: helpers for your automations.',
      collapsible: false,
      // Built-in tools, then the ones that come from an installed integration or a project
      cards: sorted([
        ...entryCards('virtual'),
        ...(filter.value === 'all' ? allDevices.value : [])
          .filter((device) => device.installed?.virtual === true
            && found(device.name, device.maker, device.description, ...(device.keywords ?? [])))
          .map((device) => ({ key: `device-${device.id}`, title: device.name, devices: [device], entries: [], items: [] })),
        ...(filter.value === 'all' ? parsedServerSettings.value?.communityIntegrations ?? [] : [])
          .filter((item) => item.kind === 'virtual'
            && found(item.title, item.author, item.description, ...(item.keywords ?? []),
              ...(item.devices ?? []).flatMap((device) => [device.name, device.description, ...(device.keywords ?? [])])))
          .map((item) => ({ key: `community-${item.id}`, title: item.title, devices: [], entries: [], items: [item] })),
      ]),
    },
    {
      key: 'connections',
      title: 'Connections',
      hint: 'How the server talks to devices. Setting up a device above takes care of these.',
      collapsible: true,
      cards: entryCards('source'),
    },
  ].filter((section) => section.cards.length > 0);
});

// --- Intiface engine ---

// True when a Buttplug.io connection wants the server's own engine and the machine does not have it
function needsEngineInstall(entry: IntegrationEntry | undefined): boolean {
  const engine = deviceSourcesReport.value?.intifaceEngine;

  return entry?.type === 'buttplugIoWebsocket'
    && engine !== undefined
    && !engine.available
    && engine.canInstall
    && engine.state !== 'installing'
    && instancesOf(entry).some((instance) => instance.enabled && instance.config.managedEngine === true);
}

// True when a Buttplug.io connection points at an Intiface the user runs, and it does not answer:
// the server can run Intiface itself instead
function canSwitchToOwnEngine(entry: IntegrationEntry | undefined): boolean {
  return entry?.type === 'buttplugIoWebsocket'
    && deviceSourcesReport.value?.intifaceEngine !== undefined
    && instancesOf(entry).some((instance) => instance.enabled && instance.config.managedEngine !== true && instance.error !== null);
}

async function switchToOwnEngine(): Promise<void> {
  await save((settings) => {
    for (const source of Object.values(settings.deviceSources)) {
      if (source.type === 'buttplugIoWebsocket') {
        source.config = { ...source.config, managedEngine: true };
      }
    }
  }, 'This server now runs Intiface itself');
}

// Device cards never ask technical questions: the connection is added with its defaults, and
// can still be fine-tuned under Connections
function setUp(entry: IntegrationEntry): void {
  void persist(entry, null, '', Object.fromEntries(entry.fields.map((field) => [field.key, field.default])));
}

// --- Scan now ---

// Bluetooth toys are only looked for from time to time: let the user ask for a search right away
function scannableSources(entry: IntegrationEntry | undefined): Instance[] {
  return entry?.type === 'buttplugIoWebsocket'
    ? instancesOf(entry).filter((instance) => instance.state === 'running')
    : [];
}

const scanning = ref(false);

async function scanNow(entry: IntegrationEntry): Promise<void> {
  scanning.value = true;
  const results = await Promise.all(scannableSources(entry).map((instance) => settingsStore.scanDeviceSource(instance.id)));
  appStore.displaySnackbar(
    results.some((started) => started)
      ? 'Searching for devices for 30 seconds. Turn the toy on now.'
      : 'The search could not start. Check that Intiface is running.',
    results.some((started) => started) ? 'primary' : 'red',
  );
  // The button stays busy for a moment so the search is not started over and over
  window.setTimeout(() => { scanning.value = false; }, 5000);
}

const installingEngine = ref(false);

async function installEngine(): Promise<void> {
  installingEngine.value = true;
  const started = await settingsStore.installIntifaceEngine();
  if (!started) {
    appStore.displaySnackbar('The server could not start the installation.', 'red');
  }
  await refreshStatus();
  installingEngine.value = false;
}

// --- Device cards ---

function connectionOf(device: DeviceEntry): IntegrationConnection | undefined {
  return device.connection ?? integrationOf(device.integration)?.connection;
}

// Every way the device can connect: one for most, several for an entry that covers many toys
function connectionsOf(device: DeviceEntry): IntegrationConnection[] {
  const single = connectionOf(device);

  return device.connections ?? (single !== undefined ? [single] : []);
}

// "We-Vibe" and "WeVibe Melt" are the same brand: compare letters and digits only
function plain(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function hasBrand(deviceName: string, brandNames: string[]): boolean {
  return brandNames.some((brand) => plain(deviceName).includes(plain(brand)));
}

// Whether a connected device belongs on this card. One integration can serve several brands:
// a card then only counts the devices named after its brand, and the card without a brand
// takes the ones no other card claims.
function isDeviceOf(device: DeviceEntry, connected: unknown): boolean {
  const { provider, type, deviceName } = connected as { provider?: string; type?: string; deviceName?: string };

  if (provider !== device.integration || (device.deviceType !== undefined && type !== device.deviceType)) {
    return false;
  }
  if (device.brandNames === undefined) {
    return true;
  }
  if (device.brandNames.length > 0) {
    return hasBrand(deviceName ?? '', device.brandNames);
  }

  return !allDevices.value.some((other) => other.integration === device.integration
    && (other.brandNames?.length ?? 0) > 0
    && hasBrand(deviceName ?? '', other.brandNames!));
}

function isConnected(device: DeviceEntry): boolean {
  return devicesStore.deviceList.some((connected) => isDeviceOf(device, connected));
}

function isSetUp(device: DeviceEntry): boolean {
  const entry = integrationOf(device.integration);

  return entry !== undefined && instancesOf(entry).length > 0;
}

function deviceBadge(device: DeviceEntry): Badge | null {
  if (device.installed?.active) {
    return { label: 'Active', color: 'success', icon: 'mdi-check-circle' };
  }

  const entry = integrationOf(device.integration);
  if (entry === undefined || !isSetUp(device)) {
    return null;
  }
  if (isConnected(device)) {
    return { label: 'Connected', color: 'success', icon: 'mdi-check-circle' };
  }
  if (bluetoothProblem(entry) !== null) {
    return stateDisplay.attention;
  }

  const badge = cardBadge(entry);

  // The connection runs, the device itself is just not there (yet)
  return badge === stateDisplay.running ? { label: 'Waiting for device', color: 'info', icon: 'mdi-magnify' } : badge;
}

// What stops this device from working, in words the user can act on
function deviceProblem(device: DeviceEntry): string | null {
  if (device.installed?.error !== undefined) {
    return `The server could not load the ${device.installed.integration} integration: ${device.installed.error}`;
  }

  const entry = integrationOf(device.integration);
  if (entry === undefined) {
    return null;
  }
  if (!isSupported(entry)) {
    return 'This server cannot talk to this device. Update the server to use it.';
  }

  return bluetoothProblem(entry) ?? instancesOf(entry).find((instance) => instance.error)?.error ?? null;
}

function instancesOf(entry: IntegrationEntry): Instance[] {
  const settings = parsedServerSettings.value;
  if (settings === null) {
    return [];
  }

  if (entry.kind === 'source') {
    return Object.values(settings.deviceSources)
      .filter((source) => source.type === entry.type)
      .map((source) => ({
        id: source.id,
        label: summarize(entry, source.config) || entry.title,
        enabled: source.enabled !== false,
        config: source.config ?? {},
        ...sourceStatus(source.id),
      }));
  }

  return Object.values(settings.knownDevices)
    .filter((device) => device.source === VIRTUAL_SOURCE_TYPE && device.type === entry.type)
    .map((device) => ({
      id: device.id,
      label: device.name,
      enabled: device.enabled !== false,
      config: device.config ?? {},
      ...virtualStatus(device.id, device.enabled !== false),
    }));
}

// Short text to tell two instances of the same integration apart
function summarize(entry: IntegrationEntry, config: Record<string, unknown>): string {
  // The address is ignored when the server runs Intiface itself
  if (config.managedEngine === true) {
    return 'Intiface on this server';
  }
  const firstTextField = entry.fields.find((field) => field.type === 'text');
  const value = firstTextField ? config[firstTextField.key] : undefined;

  return typeof value === 'string' ? value : '';
}

// "Running" only means the server is listening for devices: tell the user whether any showed up
function deviceCount(entry: IntegrationEntry): number {
  return devicesStore.deviceList.filter((device) => (device as { provider?: string }).provider === entry.type).length;
}

function isListening(entry: IntegrationEntry): boolean {
  return entry.kind === 'source' && instancesOf(entry).some((instance) => instance.state === 'running');
}

// A Bluetooth integration can run while the server's adapter is off, missing or not permitted
function bluetoothProblem(entry: IntegrationEntry): string | null {
  if (entry.connection !== 'bluetooth' || !isListening(entry)) {
    return null;
  }

  switch (settingsStore.deviceSourcesReport?.bluetooth?.adapterState) {
    case 'poweredOff':
      return 'Bluetooth is turned off on the machine running the server. Turn it on, no restart needed.';
    case 'unauthorized':
      return 'The server is not allowed to use Bluetooth. On Linux and Raspberry Pi, run: sudo setcap cap_net_raw+eip $(readlink -f $(which node)) then restart the server.';
    case 'unresponsive':
      return 'Bluetooth gives the server no answer, so nothing will be found. On Linux and Raspberry Pi this usually means Node is not allowed to use it. Run: sudo setcap cap_net_raw+eip $(readlink -f $(which node)) then restart the server. Bluetooth may also be blocked (sudo rfkill unblock bluetooth) or missing.';
    case 'unsupported':
      return 'No usable Bluetooth Low Energy adapter was found on the machine running the server.';
    default:
      return null;
  }
}

function canAdd(entry: IntegrationEntry): boolean {
  return isSupported(entry) && (entry.multiple || instancesOf(entry).length === 0);
}

async function save(mutate: Parameters<typeof settingsStore.updateServerSettings>[0], successMessage: string) {
  busy.value = true;
  try {
    await settingsStore.updateServerSettings(mutate);
    appStore.displaySnackbar(successMessage);
    void refreshStatus();
  } catch (e) {
    appStore.displaySnackbar(`Could not save: ${(e as Error).message}`, 'red');
  } finally {
    busy.value = false;
  }
}

// --- Add / edit dialog ---

const dialog = reactive({
  open: false,
  entry: null as IntegrationEntry | null,
  instanceId: null as string | null,
  name: '',
  values: {} as Record<string, FieldValue>,
});
const formValid = ref(false);

function openAdd(entry: IntegrationEntry): void {
  // Nothing to ask the user: add it straight away
  if (entry.kind === 'source' && entry.fields.length === 0) {
    void persist(entry, null, '', {});
    return;
  }

  dialog.entry = entry;
  dialog.instanceId = null;
  dialog.name = entry.kind === 'virtual' ? defaultName(entry) : '';
  dialog.values = Object.fromEntries(entry.fields.map((field) => [field.key, field.default]));
  dialog.open = true;
}

function openEdit(entry: IntegrationEntry, instance: Instance): void {
  dialog.entry = entry;
  dialog.instanceId = instance.id;
  dialog.name = instance.label;
  dialog.values = Object.fromEntries(
    entry.fields.map((field) => [field.key, (instance.config[field.key] as FieldValue | undefined) ?? field.default]),
  );
  dialog.open = true;
}

function defaultName(entry: IntegrationEntry): string {
  const count = instancesOf(entry).length;

  return count === 0 ? entry.title : `${entry.title} ${count + 1}`;
}

function buildConfig(entry: IntegrationEntry, values: Record<string, FieldValue>): Record<string, FieldValue> {
  const config: Record<string, FieldValue> = {};

  for (const field of entry.fields) {
    const value = values[field.key];

    if (field.type === 'number') {
      config[field.key] = Number(value);
    } else if (field.type === 'boolean') {
      config[field.key] = Boolean(value);
    } else if (typeof value === 'string' && value.trim() !== '') {
      config[field.key] = value.trim();
    }
  }

  return config;
}

async function submitDialog(): Promise<void> {
  if (dialog.entry === null || !formValid.value) {
    return;
  }

  await persist(dialog.entry, dialog.instanceId, dialog.name.trim(), buildConfig(dialog.entry, dialog.values));
  dialog.open = false;
}

async function persist(
  entry: IntegrationEntry,
  instanceId: string | null,
  name: string,
  config: Record<string, FieldValue>,
): Promise<void> {
  const id = instanceId ?? generateUuid();
  const verb = instanceId === null ? 'added' : 'updated';

  await save((settings) => {
    if (entry.kind === 'source') {
      const existing = settings.deviceSources[id];
      settings.deviceSources[id] = { id, type: entry.type, config, enabled: existing?.enabled ?? true };
      return;
    }

    // Virtual devices only run when the virtual source itself is present and enabled
    const virtualSource = Object.values(settings.deviceSources).find((source) => source.type === VIRTUAL_SOURCE_TYPE);
    if (virtualSource === undefined) {
      const sourceId = generateUuid();
      settings.deviceSources[sourceId] = { id: sourceId, type: VIRTUAL_SOURCE_TYPE, config: {}, enabled: true };
    } else {
      virtualSource.enabled = true;
    }

    const existing = settings.knownDevices[id];
    settings.knownDevices[id] = {
      ...existing,
      id,
      name,
      type: entry.type,
      source: VIRTUAL_SOURCE_TYPE,
      config,
      enabled: existing?.enabled ?? true,
    };
  }, `${entry.title} ${verb}`);
}

async function setEnabled(entry: IntegrationEntry, instance: Instance, enabled: boolean): Promise<void> {
  await save((settings) => {
    const target = entry.kind === 'source' ? settings.deviceSources[instance.id] : settings.knownDevices[instance.id];
    if (target) {
      target.enabled = enabled;
    }
  }, `${instance.label} ${enabled ? 'enabled' : 'disabled'}`);
}

// --- Remove dialog ---

const removal = reactive({
  open: false,
  entry: null as IntegrationEntry | null,
  instance: null as Instance | null,
});

function askRemove(entry: IntegrationEntry, instance: Instance): void {
  removal.entry = entry;
  removal.instance = instance;
  removal.open = true;
}

async function confirmRemove(): Promise<void> {
  const { entry, instance } = removal;
  if (entry === null || instance === null) {
    return;
  }

  removal.open = false;
  await save((settings) => {
    if (entry.kind === 'source') {
      delete settings.deviceSources[instance.id];
    } else {
      delete settings.knownDevices[instance.id];
    }
  }, `${instance.label} removed`);
}

// --- Projects from GitHub ---

const sourceEntries = integrationCatalog.filter((entry) => entry.kind === 'source');
const communityIntegrations = computed(() => parsedServerSettings.value?.communityIntegrations ?? []);

// A project describes itself in a file at the root of its repository. Everything but
// "connectsThrough" is optional; what is left out comes from GitHub (name, description, owner).
//   slvctrlplus.json
//   {
//     "name": "Zap module",
//     "version": "1.2.0",
//     "description": "What the device does, in a sentence or two.",
//     "author": "Someone",
//     "license": "MIT",
//     "icon": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\">…</svg>",
//     "guide": "https://github.com/owner/project/blob/main/BUILD.md",
//     "keywords": ["estim", "shock"],
//     "connectsThrough": "slvCtrlPlusSerial",
//     "devices": [
//       {
//         "name": "Zap module",
//         "description": "One line about this device.",
//         "model": "zap",
//         "connectsThrough": "buttplugIoWebsocket",
//         "guide": "https://github.com/owner/project/blob/main/zap/BUILD.md",
//         "keywords": ["collar"]
//       }
//     ]
//   }
// "devices" lists what the project supports. "model" is what the device reports once connected
// (the model of a SlvCtrl+ component, part of the name of a Buttplug.io toy): with it, the page
// shows whether that device is connected. A device may name its own "connectsThrough" when it
// differs from the project's: the same device name can be listed once per protocol, and each
// line is recognised through its own protocol only.
// Only real communication protocols are offered: Airotic, the 2B or the ZC95 are devices, not protocols.
const MANIFEST_FILE = 'slvctrlplus.json';
const communityProtocols = [
  { type: 'slvCtrlPlusSerial', title: 'SlvCtrl+ protocol over USB' },
  { type: 'buttplugIoWebsocket', title: 'Buttplug.io (through Intiface)' },
];

type Manifest = Partial<Pick<CommunityIntegration, 'kind' | 'title' | 'version' | 'description' | 'author' | 'license' | 'icon' | 'guideUrl' | 'sourceType' | 'keywords' | 'devices'>>;

function text(value: unknown, maxLength: number): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, maxLength) : undefined;
}

const httpsLink = (value: unknown): string | undefined => {
  const link = text(value, 500);

  return link !== undefined && /^https:\/\//i.test(link) ? link : undefined;
};

function keywordsOf(value: unknown): string[] | undefined {
  const words = (Array.isArray(value) ? value : [])
    .map((word) => text(word, 50))
    .filter((word): word is string => word !== undefined)
    .slice(0, 20);

  return words.length > 0 ? words : undefined;
}

function devicesOf(value: unknown): CommunityDevice[] | undefined {
  const devices = (Array.isArray(value) ? value : [])
    .filter((device): device is Record<string, unknown> => typeof device === 'object' && device !== null)
    .map((device) => {
      const name = text(device.name, 200);
      const description = text(device.description, 500);
      const model = text(device.model, 100);
      const sourceType = communityProtocols.find((protocol) => protocol.type === device.connectsThrough)?.type;
      const guideUrl = httpsLink(device.guide);
      const keywords = keywordsOf(device.keywords);

      return name === undefined ? undefined : {
        name,
        ...(description !== undefined && { description }),
        ...(model !== undefined && { model }),
        ...(sourceType !== undefined && { sourceType }),
        ...(guideUrl !== undefined && { guideUrl }),
        ...(keywords !== undefined && { keywords }),
      };
    })
    .filter((device): device is CommunityDevice => device !== undefined)
    .slice(0, 50);

  return devices.length > 0 ? devices : undefined;
}

// The file is written by strangers: keep only what has the expected shape
function parseManifest(content: string): Manifest {
  const raw = JSON.parse(content) as Record<string, unknown>;
  const icon = text(raw.icon, 20000);

  return {
    // Only said when it is one: anything else is a devices integration
    kind: raw.kind === 'virtual' ? 'virtual' : undefined,
    title: text(raw.name, 200),
    version: text(raw.version, 50),
    description: text(raw.description, 2000),
    author: text(raw.author, 200),
    license: text(raw.license, 100),
    icon: icon !== undefined && /^<svg[\s>]/i.test(icon) && icon.length === String(raw.icon).trim().length ? icon : undefined,
    guideUrl: httpsLink(raw.guide),
    keywords: keywordsOf(raw.keywords),
    devices: devicesOf(raw.devices),
    sourceType: communityProtocols.some((protocol) => protocol.type === raw.connectsThrough)
      ? (raw.connectsThrough as string)
      : undefined,
  };
}

// Shown through <img>, where a browser runs no script and loads nothing an SVG may reference
function iconSource(item: CommunityIntegration): string | undefined {
  return item.icon ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.icon)}` : undefined;
}

const community = reactive({
  open: false,
  url: '',
  sourceType: 'slvCtrlPlusSerial',
  // True once a project turned out not to say how it connects: only then is the user asked
  needsChoice: false,
  loading: false,
  error: '',
});

function openCommunityDialog(): void {
  community.url = '';
  community.sourceType = 'slvCtrlPlusSerial';
  community.needsChoice = false;
  community.error = '';
  community.open = true;
}

// The address changed: whatever was found out about the previous project no longer applies
watch(() => community.url, () => { community.needsChoice = false; });

// Returns what the project says about itself: nothing when it has no (readable) manifest
async function readManifest(repository: string): Promise<Manifest> {
  try {
    const response = await fetch(`https://api.github.com/repos/${repository}/contents/${MANIFEST_FILE}`, {
      headers: { Accept: 'application/vnd.github.raw+json' },
    });

    return response.ok ? parseManifest(await response.text()) : {};
  } catch {
    return {};
  }
}

function parseGithubRepository(input: string): string | null {
  const match = input.trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i)
    ?? input.trim().match(/^([\w.-]+)\/([\w.-]+)$/);

  return match ? `${match[1]}/${match[2]}` : null;
}

async function addCommunityIntegration(): Promise<void> {
  const repository = parseGithubRepository(community.url);
  if (repository === null) {
    community.error = 'Enter a GitHub repository address, such as https://github.com/owner/project';
    return;
  }
  if (communityIntegrations.value.some((item) => item.id.toLowerCase() === repository.toLowerCase())) {
    community.error = 'This project is already in your list.';
    return;
  }

  community.loading = true;
  community.error = '';

  let integration: CommunityIntegration;
  try {
    const response = await fetch(`https://api.github.com/repos/${repository}`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (response.status === 404) {
      community.error = 'GitHub has no public project at this address.';
      return;
    }
    if (!response.ok) {
      community.error = `GitHub did not answer (${response.status}). Try again in a few minutes.`;
      return;
    }

    // The project's own file decides; the user is only asked when it says nothing
    const manifest = await readManifest(repository);
    // A virtual tool connects through nothing: there is no protocol to ask for
    if (manifest.sourceType === undefined && manifest.kind !== 'virtual' && !community.needsChoice) {
      community.needsChoice = true;
      return;
    }

    const data = await response.json();
    integration = {
      id: String(data.full_name ?? repository),
      url: String(data.html_url ?? `https://github.com/${repository}`),
      title: manifest.title ?? String(data.name ?? repository),
      description: manifest.description ?? String(data.description ?? '').slice(0, 2000),
      author: manifest.author ?? String(data.owner?.login ?? repository.split('/')[0]),
      sourceType: manifest.sourceType ?? (manifest.kind === 'virtual' ? VIRTUAL_SOURCE_TYPE : community.sourceType),
      // Optional ones are left out rather than stored empty
      ...(manifest.kind !== undefined && { kind: manifest.kind }),
      ...(manifest.version !== undefined && { version: manifest.version }),
      ...(manifest.icon !== undefined && { icon: manifest.icon }),
      ...(manifest.guideUrl !== undefined && { guideUrl: manifest.guideUrl }),
      ...(manifest.license !== undefined && { license: manifest.license }),
      ...(manifest.keywords !== undefined && { keywords: manifest.keywords }),
      ...(manifest.devices !== undefined && { devices: manifest.devices }),
    };
  } catch {
    community.error = 'Could not reach GitHub. This device needs internet access to look the project up.';
    return;
  } finally {
    community.loading = false;
  }

  await save((settings) => {
    settings.communityIntegrations = [...(settings.communityIntegrations ?? []), integration];
  }, `${integration.title} added`);
  community.open = false;
}

async function removeCommunityIntegration(item: CommunityIntegration): Promise<void> {
  await save((settings) => {
    settings.communityIntegrations = (settings.communityIntegrations ?? []).filter((other) => other.id !== item.id);
  }, `${item.title} removed`);
}

// Whether a device the project lists is connected right now; undefined when it cannot be told
// (the project gave no "model" to recognise it by)
function communityDeviceConnected(item: CommunityIntegration, device: CommunityDevice): boolean | undefined {
  if (device.model === undefined) {
    return undefined;
  }

  const model = plain(device.model);
  const sourceType = device.sourceType ?? item.sourceType;

  return devicesStore.deviceList.some((connected) => {
    const { provider, type, deviceModel, deviceName } = connected as
      { provider?: string; type?: string; deviceModel?: string; deviceName?: string };

    if (provider !== sourceType) {
      return false;
    }

    return sourceType === 'buttplugIoWebsocket'
      ? plain(deviceName ?? '').includes(model)
      : plain(type ?? '') === model || plain(deviceModel ?? '') === model;
  });
}

// Only said for a device that does not use the project's own protocol
function communityDeviceProtocol(item: CommunityIntegration, device: CommunityDevice): string | undefined {
  if (device.sourceType === undefined || device.sourceType === item.sourceType) {
    return undefined;
  }

  const entry = integrationOf(device.sourceType);
  const title = entry?.title ?? device.sourceType;

  return entry !== undefined && instancesOf(entry).length > 0 ? `Through ${title}` : `Through ${title}, which is not added yet`;
}

function sourceEntryOf(item: CommunityIntegration): IntegrationEntry | undefined {
  return sourceEntries.find((entry) => entry.type === item.sourceType);
}

// A project works once the integration it connects through is added and running
function communityState(item: CommunityIntegration): 'ready' | 'off' | 'missing' {
  const entry = sourceEntryOf(item);
  const instances = entry ? instancesOf(entry) : [];

  if (instances.length === 0) return 'missing';

  return instances.some((instance) => instance.state === 'running' || instance.state === 'unknown') ? 'ready' : 'off';
}

const requiredRule = (value: unknown) => (value !== '' && value !== null && value !== undefined) || 'Required';
</script>

<template>
  <v-container v-if="parsedServerSettings !== null" fluid class="px-sm-6 integrations-page">
    <h2 class="text-h4 text-grey-darken-1 py-4">Integrations</h2>
    <p class="text-body-1 text-medium-emphasis mb-4">
      Find your device and set it up. Each card shows whether it is really connected.
    </p>

    <v-alert
      v-if="deviceSourcesReportAvailable === false"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-4"
    >
      This server is too old to confirm that an integration is really running. Restart the server after adding
      one, then check that its devices show up.
    </v-alert>

    <v-text-field
      v-model="search"
      label="Search a device or a brand"
      placeholder="Striker, 2B, Lovense…"
      prepend-inner-icon="mdi-magnify"
      variant="outlined"
      density="comfortable"
      clearable
      hide-details
      class="mb-3"
      style="max-width: 520px"
      @click:clear="search = ''"
    />

    <div class="d-flex align-center flex-wrap mb-2" style="gap: 8px">
    <v-chip-group v-model="filter" mandatory selected-class="text-primary">
      <v-chip
        v-for="item in filters"
        :key="item.value"
        :value="item.value"
        :prepend-icon="item.icon"
        variant="outlined"
        filter
      >
        {{ item.label }}
      </v-chip>
    </v-chip-group>
    <v-spacer />
    <v-btn color="primary" variant="tonal" prepend-icon="mdi-github" :disabled="busy" @click="openCommunityDialog">
      Add from GitHub
    </v-btn>
    </div>

    <p v-if="sections.length === 0" class="text-body-1 text-medium-emphasis mt-6">
      Nothing matches. A device missing from this list may still work: try "Other SlvCtrl+ component" for
      DIY hardware or "Other Bluetooth toy" for commercial toys.
    </p>

    <section v-for="section in sections" :key="section.key" class="mt-6" :data-section="section.key">
    <div class="d-flex align-center flex-wrap" style="gap: 8px">
      <div>
        <h3 class="text-h6">{{ section.title }}</h3>
        <p class="text-body-2 text-medium-emphasis mb-3">{{ section.hint }}</p>
      </div>
      <v-spacer />
      <v-btn
        v-if="section.collapsible"
        variant="text"
        :append-icon="showConnections ? 'mdi-chevron-up' : 'mdi-chevron-down'"
        @click="showConnections = !showConnections"
      >
        {{ showConnections ? 'Hide' : 'Show' }}
      </v-btn>
    </div>
    <v-row v-show="!section.collapsible || showConnections">
      <template v-for="card in section.cards" :key="card.key">
        <v-col v-for="device in card.devices" :key="`${card.key}:${device.id}`" cols="12" md="6" lg="4" xl="3">
          <v-card class="d-flex flex-column fill-height" :data-device="device.id">
            <v-card-item>
              <template #prepend>
                <v-avatar color="primary" variant="tonal" rounded>
                  <img v-if="device.installed?.icon" :src="svgSource(device.installed.icon)" alt="" width="28" height="28" />
                  <v-icon v-else :icon="device.icon" />
                </v-avatar>
              </template>
              <v-card-title>{{ device.name }}</v-card-title>
              <v-card-subtitle style="opacity: 1; white-space: normal">
                <span class="text-medium-emphasis">
                  {{ device.maker }}
                  <template v-for="connection in connectionsOf(device)" :key="connection">
                    ·
                    <v-icon size="small" :icon="connectionLabels[connection].icon" />
                    {{ connectionLabels[connection].label }}
                  </template>
                </span>
                <v-chip
                  v-if="device.installed"
                  class="ml-2"
                  size="x-small"
                  variant="tonal"
                  prepend-icon="mdi-puzzle"
                  data-installed-integration
                >
                  Community<template v-if="device.installed.version"> · v{{ device.installed.version.replace(/^v/i, '') }}</template>
                </v-chip>
                <v-tooltip v-if="device.installed?.needsInternet" location="top" max-width="260">
                  <template #activator="{ props: tooltip }">
                    <v-chip v-bind="tooltip" class="ml-1" size="x-small" variant="tonal" color="info" prepend-icon="mdi-web" data-needs-internet>
                      Needs internet
                    </v-chip>
                  </template>
                  The machine running the server must be online for this to work.
                </v-tooltip>
              </v-card-subtitle>
              <template #append>
                <v-chip
                  v-if="deviceBadge(device)"
                  :color="deviceBadge(device)!.color"
                  :prepend-icon="deviceBadge(device)!.icon"
                  size="small"
                  variant="tonal"
                  data-card-state
                >
                  {{ deviceBadge(device)!.label }}
                </v-chip>
              </template>
            </v-card-item>
            <v-card-text class="flex-grow-1">
              <p>{{ device.description }}</p>
              <p v-if="device.brands" class="text-caption text-medium-emphasis mt-2" data-brands>
                Works with {{ device.brands.join(', ') }} and more.
                <a v-if="device.brandsUrl" :href="device.brandsUrl" target="_blank" rel="noopener">See every supported toy</a>
              </p>
              <v-alert
                v-if="device.installed?.error"
                type="error"
                variant="tonal"
                density="compact"
                class="mt-3"
                data-installed-error
              >
                {{ deviceProblem(device) }}
              </v-alert>
              <v-alert
                v-else-if="isSetUp(device) && !isConnected(device) && deviceProblem(device) !== null"
                type="warning"
                variant="tonal"
                density="compact"
                class="mt-3"
              >
                {{ deviceProblem(device) }}
              </v-alert>
              <template v-if="isSetUp(device) && !isConnected(device)">
                <p class="text-caption text-medium-emphasis mt-3 mb-1">What is left to do:</p>
                <ol class="text-body-2 pl-5">
                  <li v-for="step in device.steps" :key="step">{{ step }}</li>
                </ol>
              </template>
              <v-btn
                v-if="needsEngineInstall(integrationOf(device.integration))"
                color="primary"
                variant="flat"
                prepend-icon="mdi-download"
                class="mt-3"
                :loading="installingEngine"
                data-install-engine
                @click="installEngine"
              >
                Install Intiface engine
              </v-btn>
              <p v-if="needsEngineInstall(integrationOf(device.integration))" class="text-caption text-medium-emphasis mt-1">
                Downloads the official engine (about 8 MB) from GitHub onto the machine running the server.
              </p>
              <v-btn
                v-if="canSwitchToOwnEngine(integrationOf(device.integration))"
                color="primary"
                variant="flat"
                prepend-icon="mdi-server"
                class="mt-3"
                :disabled="busy"
                data-own-engine
                @click="switchToOwnEngine"
              >
                Run Intiface on this server
              </v-btn>
              <v-btn
                v-if="scannableSources(integrationOf(device.integration)).length > 0"
                variant="tonal"
                prepend-icon="mdi-radar"
                class="mt-3"
                :loading="scanning"
                data-scan-now
                @click="scanNow(integrationOf(device.integration)!)"
              >
                Scan now
              </v-btn>
            </v-card-text>
            <v-card-actions>
              <span v-if="device.installed?.active" class="text-caption text-medium-emphasis pl-2" data-installed-active>
                Nothing to set up
              </span>
              <v-btn
                v-else-if="!isSetUp(device) && integrationOf(device.integration) && canAdd(integrationOf(device.integration)!)"
                color="primary"
                variant="tonal"
                prepend-icon="mdi-plus"
                :disabled="busy"
                @click="setUp(integrationOf(device.integration)!)"
              >
                Set up
              </v-btn>
              <span v-else-if="isSetUp(device)" class="text-caption text-medium-emphasis pl-2">
                Through {{ integrationOf(device.integration)!.title }}
              </span>
              <span v-else class="text-caption text-error pl-2">Not available on this server</span>
              <v-spacer />
              <v-btn
                v-if="device.docUrl"
                :href="device.docUrl"
                target="_blank"
                rel="noopener"
                variant="text"
                append-icon="mdi-open-in-new"
              >
                Guide
              </v-btn>
            </v-card-actions>
          </v-card>
        </v-col>
        <v-col v-for="entry in card.entries" :key="`${card.key}:${entry.type}`" cols="12" md="6" lg="4" xl="3">
          <v-card class="d-flex flex-column fill-height" :data-integration="entry.type">
            <v-card-item>
              <template #prepend>
                <v-avatar color="primary" variant="tonal" rounded>
                  <v-icon :icon="entry.icon" />
                </v-avatar>
              </template>
              <v-card-title>{{ entry.title }}</v-card-title>
              <v-card-subtitle style="opacity: 1">
                <span class="text-medium-emphasis">
                  <v-icon size="small" :icon="connectionLabels[entry.connection].icon" />
                  {{ connectionLabels[entry.connection].label }}
                </span>
                <v-chip
                  v-if="entry.official"
                  class="ml-2"
                  color="primary"
                  size="x-small"
                  variant="tonal"
                  prepend-icon="mdi-check-decagram"
                >
                  Official
                </v-chip>
              </v-card-subtitle>
              <template #append>
                <v-chip
                  v-if="cardBadge(entry)"
                  :color="cardBadge(entry)!.color"
                  :prepend-icon="cardBadge(entry)!.icon"
                  size="small"
                  variant="tonal"
                  data-card-state
                >
                  {{ cardBadge(entry)!.label }}
                </v-chip>
              </template>
            </v-card-item>

            <v-card-text class="flex-grow-1">
              <p>{{ entry.description }}</p>
              <p v-if="entry.setup" class="text-caption text-medium-emphasis mt-2">
                <v-icon size="small" icon="mdi-information-outline" /> {{ entry.setup }}
              </p>
              <v-alert
              v-if="bluetoothProblem(entry) !== null"
              type="warning"
              variant="tonal"
              density="compact"
              class="mt-3"
            >
              {{ bluetoothProblem(entry) }}
            </v-alert>
            <p v-else-if="isListening(entry)" class="text-body-2 mt-3" data-device-count>
              <template v-if="deviceCount(entry) > 0">
                <v-icon size="small" color="success" icon="mdi-check-circle" />
                {{ deviceCount(entry) }} {{ deviceCount(entry) === 1 ? 'device' : 'devices' }} connected.
              </template>
              <template v-else>
                <v-icon size="small" color="warning" icon="mdi-magnify" />
                Waiting for a device: none detected yet. It will appear under Devices as soon as the server sees it.
              </template>
            </p>
              <v-btn
                v-if="needsEngineInstall(entry)"
                color="primary"
                variant="flat"
                prepend-icon="mdi-download"
                class="mt-3"
                :loading="installingEngine"
                data-install-engine
                @click="installEngine"
              >
                Install Intiface engine
              </v-btn>
              <p v-if="needsEngineInstall(entry)" class="text-caption text-medium-emphasis mt-1">
                Downloads the official engine (about 8 MB) from GitHub onto the machine running the server.
              </p>
              <v-btn
                v-if="canSwitchToOwnEngine(entry)"
                color="primary"
                variant="flat"
                prepend-icon="mdi-server"
                class="mt-3"
                :disabled="busy"
                data-own-engine
                @click="switchToOwnEngine"
              >
                Run Intiface on this server
              </v-btn>
              <v-btn
                v-if="scannableSources(entry).length > 0"
                variant="tonal"
                prepend-icon="mdi-radar"
                class="mt-3"
                :loading="scanning"
                data-scan-now
                @click="scanNow(entry!)"
              >
                Scan now
              </v-btn>
            <p v-if="!isSupported(entry)" class="text-caption text-error mt-2">
                <v-icon size="small" icon="mdi-alert-circle" /> This server does not include this integration.
                Update the server to use it.
              </p>

              <v-list v-if="instancesOf(entry).length > 0" density="compact" class="mt-2 pa-0 bg-transparent">
                <v-list-item v-for="instance in instancesOf(entry)" :key="instance.id" class="px-0">
                  <v-list-item-title :class="{ 'text-disabled': !instance.enabled }">
                    {{ instance.label }}
                  </v-list-item-title>
                  <v-list-item-subtitle
                    v-if="instancesOf(entry).length > 1 || instance.error"
                    class="mt-1"
                    style="opacity: 1; display: block; -webkit-line-clamp: unset; white-space: normal"
                  >
                    <!-- With several of the same integration, say which one the card badge is about -->
                    <v-chip
                      v-if="instancesOf(entry).length > 1"
                      :color="stateDisplay[instance.state].color"
                      :prepend-icon="stateDisplay[instance.state].icon"
                      size="x-small"
                      variant="tonal"
                    >
                      {{ stateDisplay[instance.state].label }}
                    </v-chip>
                    <div v-if="instance.error" class="text-caption text-warning text-wrap mt-1">{{ instance.error }}</div>
                  </v-list-item-subtitle>
                  <template #append>
                    <v-switch
                      :model-value="instance.enabled"
                      :disabled="busy"
                      :aria-label="`Enable ${instance.label}`"
                      color="primary"
                      density="compact"
                      hide-details
                      class="mr-2"
                      @update:model-value="setEnabled(entry, instance, $event === true)"
                    />
                    <v-btn
                      v-if="entry.fields.length > 0 || entry.kind === 'virtual'"
                      icon="mdi-pencil"
                      size="small"
                      variant="text"
                      :aria-label="`Edit ${instance.label}`"
                      :disabled="busy"
                      @click="openEdit(entry, instance)"
                    />
                    <v-btn
                      icon="mdi-delete-outline"
                      size="small"
                      variant="text"
                      :aria-label="`Remove ${instance.label}`"
                      :disabled="busy"
                      @click="askRemove(entry, instance)"
                    />
                  </template>
                </v-list-item>
              </v-list>
            </v-card-text>

            <v-card-actions>
              <v-btn
                v-if="canAdd(entry)"
                color="primary"
                variant="tonal"
                prepend-icon="mdi-plus"
                :disabled="busy"
                @click="openAdd(entry)"
              >
                {{ instancesOf(entry).length > 0 ? 'Add another' : 'Add' }}
              </v-btn>
              <v-spacer />
              <v-btn
                v-if="entry.docUrl"
                :href="entry.docUrl"
                target="_blank"
                rel="noopener"
                variant="text"
                append-icon="mdi-open-in-new"
              >
                Guide
              </v-btn>
            </v-card-actions>
          </v-card>
        </v-col>
        <v-col v-for="item in card.items" :key="item.id" cols="12" md="6" lg="4" xl="3">
          <v-card class="d-flex flex-column fill-height" :data-community="item.id">
            <v-card-item>
              <template #prepend>
                <v-avatar color="primary" variant="tonal" rounded>
                  <img v-if="item.icon" :src="iconSource(item)" alt="" width="28" height="28" />
                  <v-icon v-else icon="mdi-github" />
                </v-avatar>
              </template>
              <v-card-title>
                {{ item.title }}
                <span v-if="item.version" class="text-caption text-medium-emphasis ml-1">v{{ item.version.replace(/^v/i, '') }}</span>
              </v-card-title>
              <v-card-subtitle style="opacity: 1">
                <span class="text-medium-emphasis">by {{ item.author }}<template v-if="item.license"> · {{ item.license }}</template></span>
                <v-chip
                  v-if="isOfficialProject(item)"
                  class="ml-2"
                  color="primary"
                  size="x-small"
                  variant="tonal"
                  prepend-icon="mdi-check-decagram"
                >
                  Official
                </v-chip>
                <v-chip v-else class="ml-2" size="x-small" variant="tonal" prepend-icon="mdi-account-group">
                  Community
                </v-chip>
              </v-card-subtitle>
              <template #append>
                <v-chip
                  v-if="communityState(item) === 'ready'"
                  :color="stateDisplay.running.color"
                  :prepend-icon="stateDisplay.running.icon"
                  size="small"
                  variant="tonal"
                >
                  {{ stateDisplay.running.label }}
                </v-chip>
              </template>
            </v-card-item>
            <v-card-text class="flex-grow-1">
              <p>{{ item.description || 'No description on GitHub.' }}</p>
              <template v-if="item.devices && item.devices.length > 0">
                <p class="text-caption text-medium-emphasis mt-3 mb-1">Supported devices</p>
                <v-list density="compact" class="pa-0 bg-transparent" data-community-devices>
                  <v-list-item
                    v-for="device in item.devices"
                    :key="`${device.sourceType ?? ''}/${device.model ?? ''}/${device.name}`"
                    class="px-0"
                    min-height="32"
                  >
                    <template #prepend>
                      <v-icon
                        size="small"
                        class="mr-2"
                        :color="communityDeviceConnected(item, device) ? 'success' : undefined"
                        :icon="communityDeviceConnected(item, device) ? 'mdi-check-circle' : 'mdi-circle-small'"
                      />
                    </template>
                    <v-list-item-title class="text-body-2">
                      {{ device.name }}
                      <span v-if="communityDeviceConnected(item, device)" class="text-caption text-success ml-1">Connected</span>
                    </v-list-item-title>
                    <v-list-item-subtitle v-if="device.description" style="white-space: normal; -webkit-line-clamp: unset; display: block">
                      {{ device.description }}
                    </v-list-item-subtitle>
                    <v-list-item-subtitle v-if="communityDeviceProtocol(item, device)">
                      {{ communityDeviceProtocol(item, device) }}
                    </v-list-item-subtitle>
                    <template v-if="device.guideUrl" #append>
                      <v-btn
                        :href="device.guideUrl"
                        target="_blank"
                        rel="noopener"
                        icon="mdi-open-in-new"
                        size="x-small"
                        variant="text"
                        :aria-label="`Guide for ${device.name}`"
                      />
                    </template>
                  </v-list-item>
                </v-list>
              </template>
              <p v-if="item.kind === 'virtual' && !sourceEntryOf(item)" class="text-caption mt-3" data-virtual-project>
                <v-icon size="small" icon="mdi-cube-outline" />
                A virtual tool: no hardware to connect.
              </p>
              <p v-else class="text-caption mt-3">
                <template v-if="communityState(item) === 'ready'">
                  <v-icon size="small" color="success" icon="mdi-check-circle" />
                  Connects through {{ sourceEntryOf(item)?.title }}, which is running.
                </template>
                <template v-else-if="communityState(item) === 'off'">
                  <v-icon size="small" color="warning" icon="mdi-alert" />
                  Connects through {{ sourceEntryOf(item)?.title }}, which is not running. Check it above.
                </template>
                <template v-else>
                  <v-icon size="small" color="warning" icon="mdi-alert" />
                  Needs {{ sourceEntryOf(item)?.title ?? item.sourceType }}, which is not added yet.
                </template>
              </p>
            </v-card-text>
            <v-card-actions>
              <v-btn
                v-if="communityState(item) === 'missing' && sourceEntryOf(item) && canAdd(sourceEntryOf(item)!)"
                color="primary"
                variant="tonal"
                prepend-icon="mdi-plus"
                :disabled="busy"
                @click="openAdd(sourceEntryOf(item)!)"
              >
                Add {{ sourceEntryOf(item)!.title }}
              </v-btn>
              <v-spacer />
              <v-btn
                v-if="item.guideUrl"
                :href="item.guideUrl"
                target="_blank"
                rel="noopener"
                variant="text"
                append-icon="mdi-open-in-new"
              >
                Build guide
              </v-btn>
              <v-btn :href="item.url" target="_blank" rel="noopener" variant="text" append-icon="mdi-github">
                GitHub
              </v-btn>
              <v-btn
                icon="mdi-delete-outline"
                size="small"
                variant="text"
                :aria-label="`Remove ${item.title}`"
                :disabled="busy"
                @click="removeCommunityIntegration(item)"
              />
            </v-card-actions>
          </v-card>
        </v-col>
      </template>
    </v-row>
    </section>

    <v-dialog v-model="community.open" max-width="520">
      <v-card>
        <v-form @submit.prevent="addCommunityIntegration">
          <v-card-title class="pt-4">Add a project from GitHub</v-card-title>
          <v-card-text>
            <p class="text-body-2 text-medium-emphasis mb-4">
              For devices built by others, such as DIY components. Nothing is installed on the server: the
              device connects through one of the existing integrations.
            </p>
            <v-text-field
              v-model="community.url"
              label="GitHub address"
              placeholder="https://github.com/owner/project"
              :error-messages="community.error"
              autofocus
              class="mb-2"
            />
            <p v-if="!community.needsChoice" class="text-caption text-medium-emphasis">
              Name, icon, version and how the device connects are read from the project's
              <code>{{ MANIFEST_FILE }}</code> file.
            </p>
            <template v-else>
              <v-alert type="info" variant="tonal" density="compact" class="mb-4">
                This project does not say how it connects (it has no <code>{{ MANIFEST_FILE }}</code> file), so
                please choose.
              </v-alert>
              <v-select
                v-model="community.sourceType"
                :items="communityProtocols"
                item-title="title"
                item-value="type"
                label="Communication protocol"
                hint="Most DIY components speak the SlvCtrl+ protocol over USB"
                persistent-hint
              />
            </template>
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn variant="text" @click="community.open = false">Cancel</v-btn>
            <v-btn color="primary" variant="tonal" type="submit" :loading="community.loading" :disabled="busy">Add</v-btn>
          </v-card-actions>
        </v-form>
      </v-card>
    </v-dialog>

    <v-dialog v-model="dialog.open" max-width="520">
      <v-card v-if="dialog.entry">
        <v-form v-model="formValid" @submit.prevent="submitDialog">
          <v-card-title class="pt-4">
            {{ dialog.instanceId === null ? 'Add' : 'Edit' }} {{ dialog.entry.title }}
          </v-card-title>
          <v-card-text>
            <p v-if="dialog.entry.setup" class="text-body-2 text-medium-emphasis mb-4">{{ dialog.entry.setup }}</p>

            <v-text-field
              v-if="dialog.entry.kind === 'virtual'"
              v-model="dialog.name"
              label="Name"
              :rules="[requiredRule]"
              class="mb-2"
            />

            <template v-for="field in dialog.entry.fields" :key="field.key">
              <v-switch
                v-if="field.type === 'boolean'"
                v-model="dialog.values[field.key]"
                :label="field.label"
                :hint="field.hint"
                :persistent-hint="!!field.hint"
                color="primary"
                class="mb-2"
              />
              <v-text-field
                v-else
                v-model="dialog.values[field.key]"
                :label="field.label"
                :type="field.type === 'number' ? 'number' : 'text'"
                :hint="field.hint"
                :persistent-hint="!!field.hint"
                :placeholder="field.placeholder"
                :rules="field.required ? [requiredRule] : []"
                class="mb-2"
              />
            </template>
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn variant="text" @click="dialog.open = false">Cancel</v-btn>
            <v-btn color="primary" variant="tonal" type="submit" :disabled="!formValid || busy">
              {{ dialog.instanceId === null ? 'Add' : 'Save' }}
            </v-btn>
          </v-card-actions>
        </v-form>
      </v-card>
    </v-dialog>

    <v-dialog v-model="removal.open" max-width="420">
      <v-card v-if="removal.instance">
        <v-card-title class="pt-4">Remove {{ removal.instance.label }}?</v-card-title>
        <v-card-text>Its devices will disconnect. You can add it again at any time.</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="removal.open = false">Cancel</v-btn>
          <v-btn color="error" variant="tonal" @click="confirmRemove">Remove</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
  <LoadingState v-else msg="Loading integrations" />
</template>

<style scoped>
.integrations-page {
  /* Fill the page below the 64px app bar, so a short list stays at the top instead of sinking to the bottom */
  min-height: calc(100% - 64px);
  flex: 1 0 auto;
}
</style>
