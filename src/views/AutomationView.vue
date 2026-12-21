<script setup lang="ts">
import { useAutomationStore } from '@/stores/automation';
import { storeToRefs } from 'pinia';
import {computed, defineAsyncComponent, ref, watch} from 'vue';
import { hasBlocks, stripBlocks } from '@/automation/blocks/codec';
import { useAppStore } from '@/stores/app';
import CreateForm from '@/components/automation/CreateForm.vue';
import type AutomationScript from '@/model/AutomationScript';
import LogViewer from '@/components/automation/LogViewer.vue';
import {useBackendStore} from '@/stores/backend';

const MonacoEditor = defineAsyncComponent(() => import('@/components/automation/MonacoEditor.vue'));
const BlockEditor = defineAsyncComponent(() => import('@/components/automation/BlockEditor.vue'));

const automationStore = useAutomationStore();
const appStore = useAppStore();
const backendStore = useBackendStore();

const {
  currentScriptName,
  currentCode,
  scriptRunning,
  logMessages,
  runningSince,
} = storeToRefs(automationStore);

const button = computed(() => {
  if (scriptRunning.value) {
    return {
      label: 'stop',
      color: 'red',
      icon: 'mdi-stop',
    };
  } else {
    return {
      label: 'run',
      color: 'primary',
      icon: 'mdi-play',
    };
  }
});

async function runScript(): Promise<void> {
  if (!scriptRunning.value) {
    automationStore
      .runScript()
      .then(() => {
        appStore.displaySnackbar(`Script execution started`);
      })
      .catch((e: Error) => appStore.displaySnackbar(`${e.message}`, 'red'));
  } else {
    automationStore
      .stopScript()
      .then(() => {
        appStore.displaySnackbar(`Script execution stopped`);
      })
      .catch((e: Error) => appStore.displaySnackbar(`${e.message}`, 'red'));
  }
}

async function saveScript(): Promise<void> {
  // If there's no currentScriptName to save the content to
  // we ask for a new script name, else we save the content
  // to the currently selected scriptName
  if (null === currentScriptName.value) {
    showCreateDialog.value = true;
    return;
  }

  automationStore
    .saveScript()
    .then(() => appStore.displaySnackbar(`Automation script "${currentScriptName.value}" saved`))
    .catch((e: Error) => appStore.displaySnackbar(`${e.message}`, 'red'));
}

function changeScript(newScriptName: string): void {
  automationStore
    .fetchScript(newScriptName)
    .then(() => { mode.value = preferredMode(); })
    .catch((e: Error) => appStore.displaySnackbar(`${e.message}`, 'red'));
}

function deleteScript(): void {
  automationStore
    .deleteScript(itemKeyDelete.value)
    .then(() => automationStore.fetchScripts())
    .then(() => console.log(`delete: ${itemKeyDelete.value}`))
    .then(() => {
      if (itemKeyDelete.value === currentScriptName.value) {
        currentScriptName.value = null;
        currentCode.value = automationStore.getDefaultCode();
      }

      itemKeyDelete.value = '';
      showDeleteDialog.value = false;
    })
    .catch((e: Error) => appStore.displaySnackbar(`${e.message}`, 'red'));
}

function displayDeleteDialog(scriptName: string): void {
  itemKeyDelete.value = scriptName;
  showDeleteDialog.value = true;
}

setInterval(() => {
  if (!backendStore.isServerOnline) {
    return;
  }
  automationStore.fetchScripts()
}, 5000);
automationStore.fetchScripts();

const selectOptions = computed(() =>
  automationStore.scriptList.map((file: AutomationScript) => file.fileName)
);

// ---- Blocks or code ----

type EditorMode = 'blocks' | 'code';

const isBlockScript = computed(() => hasBlocks(currentCode.value));

// Scripts written by hand open as code; block automations and untouched new ones open as blocks
function preferredMode(): EditorMode {
  return isBlockScript.value || currentCode.value === automationStore.getDefaultCode() ? 'blocks' : 'code';
}

const mode = ref<EditorMode>(preferredMode());
const showReplaceDialog = ref(false);
const showConvertDialog = ref(false);

// A newly created script only gets its name once it is saved
watch(currentScriptName, () => { mode.value = preferredMode(); });

function requestMode(newMode: EditorMode): void {
  if (newMode === mode.value) {
    return;
  }

  // Opening hand-written code as blocks would replace it with new, empty blocks
  if (newMode === 'blocks' && preferredMode() === 'code') {
    showReplaceDialog.value = true;
    return;
  }

  mode.value = newMode;
}

function replaceWithBlocks(): void {
  showReplaceDialog.value = false;
  mode.value = 'blocks';
}

function convertToCode(): void {
  currentCode.value = stripBlocks(currentCode.value);
  showConvertDialog.value = false;
  mode.value = 'code';
}

const showCreateDialog = ref(false);
const showDeleteDialog = ref(false);
const showLogDialog = ref(false);
const itemKeyDelete = ref('');
</script>

<template>
  <v-container class="fill-height d-flex flex-column flex-nowrap" fluid>
    <v-row class="flex-grow-0 w-100">
      <v-col cols="12">
        <h2 class="text-h4 text-grey-darken-1 py-4">Automation</h2>
        <v-row class="mx-0 mt-3">
          <v-select
            :items="selectOptions"
            v-model="currentScriptName"
            @update:modelValue="changeScript"
            :hide-details="true"
            density="compact"
            :disabled="scriptRunning"
          >
            <template v-slot:item="{ item, props }">
              <v-list-item v-bind="props">
                <template v-slot:append>
                  <v-icon
                    icon="mdi-trash-can"
                    @click.stop="displayDeleteDialog(item.value)"
                  />
                </template>
              </v-list-item>
            </template>
          </v-select>

          <v-btn-toggle
            :model-value="mode"
            class="ml-3"
            density="compact"
            color="primary"
            variant="outlined"
            mandatory
            :disabled="scriptRunning"
            @update:model-value="requestMode"
          >
            <v-btn value="blocks" prepend-icon="mdi-puzzle">Blocks</v-btn>
            <v-btn value="code" prepend-icon="mdi-code-braces">Code</v-btn>
          </v-btn-toggle>

          <v-btn
            color="primary"
            class="ml-3"
            @click="showCreateDialog = true"
            :disabled="scriptRunning"
          >
            <v-icon start icon="mdi-plus"></v-icon>
            create
          </v-btn>
        </v-row>
      </v-col>
    </v-row>
    <v-row class="flex-grow-1 w-100">
      <v-col cols="12">
        <BlockEditor
          v-if="mode === 'blocks'"
          v-model:code="currentCode"
          :readOnly="scriptRunning"
        ></BlockEditor>
        <div v-else class="d-flex flex-column fill-height">
          <v-alert v-if="isBlockScript" type="info" variant="tonal" density="compact" class="mb-3" style="flex: 0 0 auto">
            This is the code your blocks produce. It is read-only while the automation is built with blocks.
            <template #append>
              <v-btn size="small" variant="text" @click="showConvertDialog = true">Edit as code</v-btn>
            </template>
          </v-alert>
          <div style="flex: 1 1 0; min-height: 0">
            <MonacoEditor
              v-model:code="currentCode"
              :onSave="saveScript"
              :readOnly="scriptRunning || isBlockScript"
            ></MonacoEditor>
          </div>
        </div>
      </v-col>
    </v-row>
    <v-row class="flex-grow-0 w-100">
      <v-col cols="12">
        <v-row justify="space-between" class="mb-5 mt-1 mx-0">
          <v-sheet>
            <v-btn :color="button.color" @click="runScript">
              <v-icon start :icon="button.icon"></v-icon>
              {{ button.label }}
            </v-btn>
            <v-btn
              color="grey-darken-1"
              class="ml-3"
              @click="showLogDialog = true"
              v-if="scriptRunning"
            >
              <v-icon start icon="mdi-note-text-outline"></v-icon>
              logs
            </v-btn>
          </v-sheet>
          <v-btn
            color="grey-darken-1"
            @click="saveScript"
            :disabled="scriptRunning"
          >
            <v-icon start icon="mdi-content-save"></v-icon>
            save
          </v-btn>
        </v-row>
      </v-col>
    </v-row>
  </v-container>

  <v-dialog v-model="showDeleteDialog" persistent>
    <v-card>
      <v-card-title class="text-h5"> Delete script </v-card-title>
      <v-card-text
        >Are you sure you want to delete script <b>{{ itemKeyDelete }}</b
        >?</v-card-text
      >
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn color="grey" variant="text" @click="showDeleteDialog = false">
          Cancel
        </v-btn>
        <v-btn color="primary" variant="text" @click="deleteScript">
          Delete
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog v-model="showReplaceDialog" max-width="480">
    <v-card>
      <v-card-title class="text-h5">Replace this code with blocks?</v-card-title>
      <v-card-text>
        This script was written as code and cannot be turned into blocks.
        Switching starts a new, empty block automation in its place. Nothing is lost until you save.
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn color="grey" variant="text" @click="showReplaceDialog = false">Cancel</v-btn>
        <v-btn color="primary" variant="text" @click="replaceWithBlocks">Start with blocks</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog v-model="showConvertDialog" max-width="480">
    <v-card>
      <v-card-title class="text-h5">Edit as code?</v-card-title>
      <v-card-text>
        The automation keeps working exactly the same, but from now on you edit its code by hand.
        Once saved, it can no longer be opened as blocks.
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn color="grey" variant="text" @click="showConvertDialog = false">Cancel</v-btn>
        <v-btn color="primary" variant="text" @click="convertToCode">Edit as code</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog v-model="showCreateDialog" persistent>
    <CreateForm
      @save="showCreateDialog = false"
      @cancel="showCreateDialog = false"
    />
  </v-dialog>

  <v-dialog v-model="showLogDialog" persistent>
    <LogViewer
      :logData="logMessages"
      :runningSince="runningSince"
      @close="showLogDialog = false"
    />
  </v-dialog>
</template>
