<script setup lang="ts">
import { onMounted, provide, ref, watch } from 'vue';
import { useAutomationDevicesStore } from '@/stores/automationDevices';
import { emptyRules, newRule, parseRules, serializeRules, usedDevices } from '@/automation/rules/model';
import type { Rule, RulesDocument } from '@/automation/rules/model';
import { savedNamesKey } from './rules/context';
import RuleCard from './rules/RuleCard.vue';

const props = defineProps<{ code: string; readOnly: boolean }>();
const emit = defineEmits<{ 'update:code': [code: string] }>();

const store = useAutomationDevicesStore();
const read = (code: string): RulesDocument => parseRules(code) ?? parseRules(emptyRules())!;

const rulesDocument = ref<RulesDocument>(read(props.code));
const openRules = ref(new Set<string>());
// What this editor last produced, to tell its own changes from another automation being opened
let lastEmitted = props.code;

const openIfAlone = () => {
  const { rules } = rulesDocument.value;
  openRules.value = new Set(rules.length === 1 ? rules.map(({ id }) => id) : []);
};

provide(savedNamesKey, () => rulesDocument.value.devices);
openIfAlone();
onMounted(() => void store.refresh());

watch(() => props.code, (code) => {
  if (code !== lastEmitted) {
    lastEmitted = code;
    rulesDocument.value = read(code);
    openIfAlone();
  }
});

watch(rulesDocument, ({ rules, devices, ...rest }) => {
  const names = Object.fromEntries([...usedDevices(rules)].map((id) =>
    [id, { name: store.find(id)?.name ?? devices[id]?.name ?? 'Unknown device' }]));
  const code = serializeRules({ ...rest, devices: names, rules });

  if (code !== lastEmitted) {
    lastEmitted = code;
    emit('update:code', code);
  }
}, { deep: true });

function add(rule: Rule, at = rulesDocument.value.rules.length): void {
  rulesDocument.value.rules.splice(at, 0, rule);
  openRules.value.add(rule.id);
}

function duplicate(rule: Rule, index: number): void {
  const copy = JSON.parse(JSON.stringify(rule)) as Rule;
  add({ ...copy, id: newRule('').id, name: `${rule.name} (copy)` }, index + 1);
}

function setOpen(id: string, open: boolean): void {
  if (open) openRules.value.add(id);
  else openRules.value.delete(id);
}
</script>

<template>
  <div class="rule-editor" :class="{ 'rule-editor--locked': readOnly }" :inert="readOnly">
    <v-alert v-if="store.unsupported" type="warning" variant="tonal" density="compact">
      This server is too old to run rules. Update it to use this page.
    </v-alert>
    <div v-if="rulesDocument.rules.length === 0" class="rule-editor__empty">
      <v-icon icon="mdi-robot-outline" size="56" />
      <p class="text-h6">No rule yet</p>
      <p class="text-medium-emphasis">A rule says when something happens, and what your devices then do. For example: when a reading goes above 20, start a pattern.</p>
    </div>
    <RuleCard
      v-for="(rule, index) in rulesDocument.rules"
      :key="rule.id"
      :model-value="rule"
      :open="openRules.has(rule.id)"
      @update:open="setOpen(rule.id, $event)"
      @duplicate="duplicate(rule, index)"
      @remove="rulesDocument.rules.splice(index, 1)"
    />
    <v-btn
      class="rule-editor__add"
      prepend-icon="mdi-plus"
      color="primary"
      :variant="rulesDocument.rules.length === 0 ? 'flat' : 'tonal'"
      @click="add(newRule(`Rule ${rulesDocument.rules.length + 1}`))"
    >
      Add a rule
    </v-btn>
  </div>
</template>

<style scoped>
.rule-editor {
  display: grid;
  gap: 12px;
  align-content: start;
  max-width: 960px;
  margin: 0 auto;
}

.rule-editor--locked {
  opacity: 0.7;
}

.rule-editor__empty {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 40px 16px 8px;
  text-align: center;
}

.rule-editor__empty p {
  max-width: 46ch;
}

.rule-editor__add {
  justify-self: center;
}
</style>
