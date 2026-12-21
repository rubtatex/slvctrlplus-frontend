<script setup lang="ts">
import { computed } from 'vue';
import { useAutomationDevicesStore } from '@/stores/automationDevices';
import { describeTrigger } from '@/automation/rules/model';
import type { Rule } from '@/automation/rules/model';
import ConditionList from './ConditionList.vue';
import StepList from './StepList.vue';
import TriggerList from './TriggerList.vue';

const rule = defineModel<Rule>({ required: true });
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ duplicate: []; remove: [] }>();
const store = useAutomationDevicesStore();

const summary = computed(() => {
  const when = rule.value.when.map((trigger) => describeTrigger(trigger, store.find)).join(', or ');
  const count = rule.value.then.length;

  return when === '' ? 'Nothing sets it off yet' : `When ${when} · ${count} ${count === 1 ? 'action' : 'actions'}`;
});
</script>

<template>
  <v-card variant="outlined" class="rule" :class="{ 'rule--off': !rule.enabled }">
    <div class="rule__head">
      <v-btn
        :icon="open ? 'mdi-chevron-down' : 'mdi-chevron-right'"
        variant="text"
        size="small"
        :aria-label="open ? 'Fold' : 'Unfold'"
        :aria-expanded="open"
        @click="open = !open"
      />
      <v-text-field v-if="open" v-model="rule.name" aria-label="Name of the rule" density="compact" variant="underlined" hide-details />
      <button v-else type="button" class="rule__summary" @click="open = true">
        <span class="font-weight-medium">{{ rule.name }}</span>
        <span class="text-caption text-medium-emphasis">{{ summary }}</span>
      </button>
      <v-switch v-model="rule.enabled" color="primary" density="compact" hide-details :aria-label="`${rule.name} is on`" class="flex-grow-0" />
      <v-menu>
        <template #activator="{ props: menu }">
          <v-btn v-bind="menu" icon="mdi-dots-vertical" variant="text" size="small" aria-label="More" />
        </template>
        <v-list density="compact">
          <v-list-item prepend-icon="mdi-content-copy" title="Duplicate" @click="emit('duplicate')" />
          <v-list-item prepend-icon="mdi-trash-can" title="Delete" @click="emit('remove')" />
        </v-list>
      </v-menu>
    </div>

    <div v-if="open" class="rule__body">
      <section>
        <h3>When</h3>
        <TriggerList v-model="rule.when" />
      </section>
      <section>
        <h3>Only if <small>optional</small></h3>
        <ConditionList v-model="rule.if" />
      </section>
      <section>
        <h3>Then</h3>
        <StepList v-model="rule.then" />
      </section>
      <v-select
        v-model="rule.whenBusy"
        :items="[
          { value: 'ignore', title: 'let it finish' },
          { value: 'restart', title: 'start it over' },
        ]"
        label="If set off again while it is still running"
        density="compact"
        variant="outlined"
        hide-details
        class="rule__busy"
      />
    </div>
  </v-card>
</template>

<style scoped>
.rule {
  border-color: rgba(var(--v-theme-on-surface), 0.2);
}

.rule--off .rule__body,
.rule--off .rule__summary {
  opacity: 0.55;
}

.rule__head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
}

.rule__summary {
  flex: 1 1 0;
  min-width: 0;
  display: grid;
  text-align: left;
}

.rule__body {
  display: grid;
  gap: 20px;
  padding: 8px 16px 16px;
}

.rule__body h3 {
  margin-bottom: 8px;
  font-size: 1rem;
  font-weight: 600;
}

.rule__body h3 small {
  font-weight: 400;
  opacity: 0.7;
}

.rule__busy {
  max-width: 360px;
}
</style>
