<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import * as Blockly from 'blockly/core';
import { useSettingsStore } from '@/stores/settings';
import { useDevicesStore } from '@/stores/devices';
import { blockContext, getThemes, registerBlocks, type AttributeOption, type DeviceOption } from '@/automation/blocks/definitions';
import { extractBlocks, starterWorkspace, workspaceToScript } from '@/automation/blocks/codec';
import { toolbox } from '@/automation/blocks/toolbox';

const props = defineProps<{
  code: string;
  readOnly: boolean;
}>();

const emit = defineEmits<{ 'update:code': [code: string] }>();

const settingsStore = useSettingsStore();
const devicesStore = useDevicesStore();
const { theme } = storeToRefs(settingsStore);

const container = ref<HTMLElement | null>(null);
let workspace: Blockly.WorkspaceSvg | null = null;
let resizeObserver: ResizeObserver | null = null;
let generateTimer: number | undefined;
// The script this editor last produced, to tell our own updates from a different script being opened
let lastEmitted: string | null = null;

// ---- Devices and attributes offered by the dropdowns ----

function listDevices(): DeviceOption[] {
  const byId = new Map<string, string>();

  // Known devices first so that devices that are currently unplugged can still be picked
  for (const device of Object.values(settingsStore.parsedServerSettings?.knownDevices ?? {})) {
    byId.set(device.id, device.name);
  }
  for (const device of devicesStore.deviceList) {
    byId.set(device.deviceId, device.deviceName);
  }

  return [...byId.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function listAttributes(deviceId: string | null): AttributeOption[] {
  const selected = devicesStore.deviceList.filter((device) => deviceId === null || device.deviceId === deviceId);
  // Fall back to every attribute we know of when the device is not connected right now
  const sources = selected.length > 0 ? selected : devicesStore.deviceList;
  const byName = new Map<string, string>();

  for (const device of sources) {
    for (const attribute of Object.values(device.attributes ?? {})) {
      if (attribute === undefined || byName.has(attribute.name)) continue;

      const label = attribute.label && attribute.label !== attribute.name
        ? `${attribute.label} (${attribute.name})`
        : attribute.name;
      byName.set(attribute.name, label);
    }
  }

  return [...byName.entries()].map(([name, label]) => ({ name, label }));
}

// ---- Dialogs, in place of the browser's own prompt/confirm/alert ----

const dialog = reactive({
  open: false,
  kind: 'alert' as 'alert' | 'confirm' | 'prompt' | 'code',
  message: '',
  value: '',
  done: null as ((result: string | null) => void) | null,
});

function openDialog(kind: typeof dialog.kind, message: string, value: string, done: (result: string | null) => void) {
  dialog.kind = kind;
  dialog.message = message;
  dialog.value = value;
  dialog.done = done;
  dialog.open = true;
}

function closeDialog(accepted: boolean): void {
  const done = dialog.done;
  dialog.done = null;
  dialog.open = false;
  done?.(accepted ? dialog.value : null);
}

watch(() => dialog.open, (open) => {
  // Closed by clicking outside or pressing escape
  if (!open && dialog.done !== null) {
    closeDialog(false);
  }
});

// ---- Workspace ----

const themes = getThemes();

const currentTheme = () => (theme.value === 'dark' ? themes.dark : themes.light);

function generate(): void {
  if (workspace === null) return;

  const script = workspaceToScript(workspace);
  if (script === lastEmitted) return;

  lastEmitted = script;
  emit('update:code', script);
}

function load(script: string): void {
  if (workspace === null) return;

  window.clearTimeout(generateTimer);
  Blockly.Events.disable();
  try {
    workspace.clear();
    Blockly.serialization.workspaces.load(extractBlocks(script) ?? starterWorkspace, workspace);
  } finally {
    Blockly.Events.enable();
  }
  workspace.clearUndo();
  workspace.scrollCenter();

  // A script without blocks starts from the starter blocks, so the code has to follow
  lastEmitted = script;
  generate();
}

onMounted(() => {
  if (container.value === null) return;

  registerBlocks();

  blockContext.devices = listDevices;
  blockContext.attributes = listAttributes;
  blockContext.editCode = (code, done) =>
    openDialog('code', 'JavaScript to run', code, (result) => { if (result !== null) done(result); });

  Blockly.dialog.setAlert((message, callback) => openDialog('alert', message, '', () => callback?.()));
  Blockly.dialog.setConfirm((message, callback) => openDialog('confirm', message, '', (result) => callback(result !== null)));
  Blockly.dialog.setPrompt((message, defaultValue, callback) => openDialog('prompt', message, defaultValue, callback));

  workspace = Blockly.inject(container.value, {
    toolbox,
    theme: currentTheme(),
    renderer: 'zelos',
    media: `${import.meta.env.BASE_URL}blockly-media/`,
    readOnly: false,
    trashcan: true,
    sounds: false,
    grid: { spacing: 24, length: 2, colour: theme.value === 'dark' ? '#2c2c2c' : '#dddddd', snap: true },
    zoom: { controls: true, wheel: true, pinch: true, startScale: 0.85, minScale: 0.4, maxScale: 1.6 },
    move: { scrollbars: true, drag: true, wheel: false },
  });

  // Blocks left loose outside a "when" block would not run: show them greyed out
  workspace.addChangeListener(Blockly.Events.disableOrphans);
  workspace.addChangeListener((event) => {
    if (event.isUiEvent || workspace === null || workspace.isDragging()) return;

    window.clearTimeout(generateTimer);
    generateTimer = window.setTimeout(generate, 150);
  });

  resizeObserver = new ResizeObserver(() => {
    if (workspace !== null) Blockly.svgResize(workspace);
  });
  resizeObserver.observe(container.value);

  load(props.code);
  workspace.setIsReadOnly(props.readOnly);
});

onBeforeUnmount(() => {
  window.clearTimeout(generateTimer);
  resizeObserver?.disconnect();
  Blockly.dialog.setAlert();
  Blockly.dialog.setConfirm();
  Blockly.dialog.setPrompt();
  workspace?.dispose();
  workspace = null;
});

watch(() => props.code, (script) => {
  if (script !== lastEmitted) load(script);
});

watch(() => props.readOnly, (readOnly) => workspace?.setIsReadOnly(readOnly));

watch(theme, () => workspace?.setTheme(currentTheme()));
</script>

<template>
  <div class="block-editor" :class="{ 'block-editor--locked': readOnly }">
    <div ref="container" class="block-editor__workspace"></div>
  </div>

  <v-dialog v-model="dialog.open" :max-width="dialog.kind === 'code' ? 720 : 440">
    <v-card>
      <v-form @submit.prevent="closeDialog(true)">
        <v-card-title class="pt-4 text-wrap">{{ dialog.message }}</v-card-title>
        <v-card-text v-if="dialog.kind === 'prompt'">
          <v-text-field v-model="dialog.value" autofocus hide-details />
        </v-card-text>
        <v-card-text v-else-if="dialog.kind === 'code'">
          <v-textarea
            v-model="dialog.value"
            class="block-editor__code"
            rows="8"
            auto-grow
            autofocus
            spellcheck="false"
            hint="You can use: devices, eventDevice, notification, console, await"
            persistent-hint
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn v-if="dialog.kind !== 'alert'" variant="text" @click="closeDialog(false)">Cancel</v-btn>
          <v-btn color="primary" variant="tonal" type="submit">OK</v-btn>
        </v-card-actions>
      </v-form>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.block-editor {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 420px;
  border-radius: 4px;
  overflow: hidden;
}

.block-editor__workspace {
  position: absolute;
  inset: 0;
}

.block-editor--locked {
  opacity: 0.75;
}

.block-editor__code :deep(textarea) {
  font-family: ui-monospace, Consolas, 'Courier New', monospace;
  font-size: 14px;
}
</style>
