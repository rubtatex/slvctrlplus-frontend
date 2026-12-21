<script setup lang="ts">
import { ref } from 'vue';
import { useAutomationStore } from '@/stores/automation.js';
import { useAppStore } from '@/stores/app.js';
import { parseRules, RULES_EXTENSION } from '@/automation/rules/model';
import type { AutomationKind } from '@/stores/automation';

const emit = defineEmits(['save', 'cancel']);

const appStore = useAppStore();
const automationStore = useAutomationStore();

const newScriptName = ref('');
const isValid = ref(true);
const kind = ref<AutomationKind>('rules');

const scriptNameRules = [
  (value: string) => {
    if (value) return true;
    return 'You must enter a name.';
  },
  (value: string) => {
    if (value.length >= 3) return true;
    return 'The name needs to be at least 3 characters long.';
  },
  (value: string) => {
    if (value.length <= 64) return true;
    return 'The name can be no more than 64 characters long.';
  },
  (value: string) => {
    if (value.match(/^[a-z\d-_.]+$/)) return true;
    return 'Only lower case letters, numbers, hyphens, underscores and dots are allowed.';
  },
];

function createScript(): void {
  const scriptNameWithExt = `${newScriptName.value}${kind.value === 'rules' ? RULES_EXTENSION : '.js'}`;
  const isRulesDraft = parseRules(automationStore.currentCode) !== null;

  // What was made before it had a name is kept, unless something else is asked for
  if (null !== automationStore.currentScriptName || isRulesDraft !== (kind.value === 'rules')) {
    automationStore.currentCode = automationStore.getDefaultCode(kind.value);
  }
  automationStore.currentScriptName = scriptNameWithExt;

  automationStore
    .saveScript()
    .then(() => {
      automationStore.fetchScripts();
      automationStore.fetchScript(scriptNameWithExt);
    })
    .then(() => {
      emit('save');
      newScriptName.value = '';
    })
    .catch((e: Error) => appStore.displaySnackbar(`${e.message}`, 'red'));
}
</script>

<template>
  <v-form @submit.prevent v-model="isValid">
    <v-card>
      <v-card-title>
        <span class="text-h5">New automation</span>
      </v-card-title>
      <v-card-text>
        <v-text-field
          label="Name*"
          required
          :rules="scriptNameRules"
          v-model="newScriptName"
        ></v-text-field>
        <v-radio-group v-model="kind" hide-details>
          <v-radio value="rules" label="Rules: when something happens, do this. No code." />
          <v-radio value="code" label="Code: write a script yourself." />
        </v-radio-group>
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn color="grey" variant="text" @click="emit('cancel')">
          Cancel
        </v-btn>
        <v-btn
          color="primary"
          variant="text"
          type="submit"
          :disabled="!isValid"
          @click="createScript"
        >
          Save
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-form>
</template>
