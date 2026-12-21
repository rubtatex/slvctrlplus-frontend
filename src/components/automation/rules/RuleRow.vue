<script setup lang="ts">
// One line of a rule: an icon, its fields, and what can be done with it
defineProps<{ icon: string; canMoveUp?: boolean; canMoveDown?: boolean; movable?: boolean }>();
const emit = defineEmits<{ remove: []; move: [by: -1 | 1] }>();
</script>

<template>
  <div class="row">
    <v-icon :icon="icon" class="row__icon" color="primary" />
    <div class="row__body"><slot /></div>
    <div class="row__tools">
      <template v-if="movable">
        <v-btn icon="mdi-arrow-up" size="x-small" variant="text" aria-label="Move up" title="Move up" :disabled="!canMoveUp" @click="emit('move', -1)" />
        <v-btn icon="mdi-arrow-down" size="x-small" variant="text" aria-label="Move down" title="Move down" :disabled="!canMoveDown" @click="emit('move', 1)" />
      </template>
      <v-btn icon="mdi-close" size="x-small" variant="text" aria-label="Remove" title="Remove" @click="emit('remove')" />
    </div>
  </div>
</template>

<style scoped>
.row {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) auto;
  gap: 12px;
  padding: 12px;
  border-radius: 8px;
  background: rgba(var(--v-theme-on-surface), 0.05);
}

.row__icon {
  margin-top: 8px;
}

.row__body {
  display: grid;
  gap: 10px;
  align-content: center;
  min-height: 40px;
}

.row__tools {
  display: flex;
  align-items: center;
  height: 40px;
}

.row__body :deep(.fields) {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr));
  align-items: center;
  gap: 8px;
}

@media (max-width: 600px) {
  .row {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .row__icon {
    margin-top: 0;
    align-self: center;
  }

  .row__tools {
    grid-row: 1;
    grid-column: 2;
    height: 28px;
  }

  .row__body {
    grid-column: 1 / -1;
  }
}
</style>
