<script setup lang="ts">
import {defineAsyncComponent, nextTick, onBeforeUnmount, ref, watch} from 'vue';
import { useSettingsStore } from '@/stores/settings';
import { useAppStore } from '@/stores/app';
import { storeToRefs } from 'pinia';
import type * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
import {useBackendStore} from '@/stores/backend';
import { useRoute } from 'vue-router';
import SystemHealth from '@/components/settings/SystemHealth.vue';

// Load Monaco Editor asynchronously for performance reasons
const MonacoEditor = defineAsyncComponent(() => import('monaco-editor-vue3'));

// Lets other pages link straight to the server tab with ?tab=server
const tab = ref(useRoute().query.tab === 'server' ? 'tab-server' : 'tab-ui');

const validUserInterfaceFrom = ref(false);

const settingsStore = useSettingsStore();
const appStore = useAppStore();
const backendStore = useBackendStore();
const { theme, themePreference, serverSettings, validationErrors } = storeToRefs(settingsStore);

let resizeHandler: (() => void) | null = null;
let editorInstance: monaco.editor.IStandaloneCodeEditor | null = null;
const options: monaco.editor.IEditorOptions = {
  fontSize: 16,
  scrollBeyondLastLine: false,
  minimap: { enabled: false },
};

watch(tab, async (newVal) => {
  if (newVal === 'tab-server') {
    await nextTick();
    editorInstance?.layout();
  }
});

function editorWillMount(monacoInstance: typeof monaco): void {
  monacoInstance.languages.json.jsonDefaults.setDiagnosticsOptions({
    validate: true,
    allowComments: false,
  });
}

function storeEditorInstance(
  editor: monaco.editor.IStandaloneCodeEditor
): void {
  const container = document.getElementById('monaco-wrapper');

  if (container) {
    const rect = container.getBoundingClientRect();
    editor.layout({ width: rect.width, height: rect.height });
  }

  resizeHandler = () => {
    // make editor as small as possible
    editor.layout({ width: 0, height: 0 });

    // wait for next frame to ensure last layout finished
    window.requestAnimationFrame(() => {
      const monacoElement = document.getElementById('monaco-wrapper');

      if (null === editor || null === monacoElement) {
        return;
      }

      // get the parent dimensions and re-layout the editor
      const rect = monacoElement.getBoundingClientRect();
      editor.layout({ width: rect.width, height: rect.height });
    });
  };
  window.addEventListener('resize', resizeHandler);
  editorInstance = editor;
}

onBeforeUnmount(() => {
  if (resizeHandler) {
    window.removeEventListener('resize', resizeHandler);
  }
});

function saveServerSettings(): void {
  settingsStore.saveServerSettings()
      .then(() => appStore.displaySnackbar(`Server settings saved`))
      .catch((err: Error) => appStore.displaySnackbar(`Sever settings could not be saved: ${err.message}`, 'red'));
}

function clearBackendUrl(): void {
  console.log(`Reset backend url`)
  backendStore.clearBackendUrl();
  location.reload();
}
</script>

<template>
  <v-container fluid class="px-sm-6 d-flex align-start flex-column fill-height">
    <h2 class="text-h4 text-grey-darken-1 py-4">Settings</h2>

    <v-container fluid class="px-0">
      <v-tabs v-model="tab" color="primary">
        <v-tab value="tab-ui">User Interface</v-tab>
        <v-tab value="tab-server">Server</v-tab>
      </v-tabs>

      <v-window v-model="tab" class="mt-4">
        <v-window-item value="tab-ui">
          <v-form v-model="validUserInterfaceFrom">
            <v-divider class="my-4" />
            <v-row class="align-center">
              <v-col cols="12" sm="2" class="pb-0 pb-md-4">
                <label id="theme-label">
                  <strong>Theme</strong>
                  <div class="text-caption text-grey">Auto follows this device's own setting</div>
                </label>
              </v-col>
              <v-col cols="12" sm="10">
                <v-btn-toggle
                    v-model="themePreference"
                    aria-labelledby="theme-label"
                    color="primary"
                    variant="outlined"
                    density="comfortable"
                    mandatory
                >
                  <v-btn value="dark" prepend-icon="mdi-weather-night">Dark</v-btn>
                  <v-btn value="light" prepend-icon="mdi-white-balance-sunny">Light</v-btn>
                  <v-btn value="auto" prepend-icon="mdi-theme-light-dark">Auto</v-btn>
                </v-btn-toggle>
              </v-col>
            </v-row>

            <v-divider class="my-4" />
          </v-form>
        </v-window-item>

        <v-window-item value="tab-server">
          <h3 class="text-h6 mb-3">Connection</h3>
          <v-row class="align-center">
            <v-col cols="12" sm="2" class="pb-0 pb-md-4">
              <label for="backend-url">
                <strong>Server URL</strong>
                <div class="text-caption text-grey">The server this browser connects to</div>
              </label>
            </v-col>
            <v-col cols="12" sm="10" class="d-flex align-center">
              <v-text-field
                  id="backend-url"
                  v-model="backendStore.backendUrl"
                  hide-details
                  readonly
                  disabled
              ></v-text-field>
              <v-btn color="primary" class="ml-4" @click="clearBackendUrl">Change</v-btn>
            </v-col>
          </v-row>

          <h3 class="text-h6 mt-8 mb-1">Health</h3>
          <p class="text-body-2 text-medium-emphasis mb-4">
            The machine running the SlvCtrl+ server, not the device you are looking at this page on.
          </p>
          <SystemHealth class="mb-8" />

          <h3 class="text-h6 mb-3">Configuration file</h3>
          <v-alert type="warning" variant="tonal">
            Be cautious! Messing with the server settings can lead to an unusable device.
          </v-alert>
          <v-alert type="error" variant="tonal" v-if="validationErrors !== null">
            <p>{{ validationErrors.message }}</p>
            <ul class="pl-4 list-disc">
              <li v-for="(error, index) in validationErrors.errors" :key="index">
                {{ error.instancePath }} {{ error.message }}
              </li>
            </ul>
          </v-alert>
          <v-form v-model="validUserInterfaceFrom" @submit.prevent="saveServerSettings">
            <v-row>
              <v-col cols="12">
                <v-container class="ma-0 pa-0" id="monaco-wrapper" fluid style="height: 640px;">
                  <MonacoEditor
                    :theme="theme === 'dark' ? 'vs-dark' : 'vs'"
                    :options="options"
                    language="json"
                    v-model:value="serverSettings"
                    @editorDidMount="storeEditorInstance"
                    @editorWillMount="editorWillMount"
                    v-show="tab === 'tab-server'"
                  ></MonacoEditor>
                </v-container>
              </v-col>
            </v-row>
            <v-row>
              <v-col cols="6">
                <v-btn color="primary" type="submit">Save</v-btn>
              </v-col>
            </v-row>
          </v-form>
        </v-window-item>
      </v-window>
    </v-container>
  </v-container>
</template>

<style scoped>
</style>
