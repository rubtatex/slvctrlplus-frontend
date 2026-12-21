<script setup lang="ts">
import { computed } from 'vue';

// Battery level at the bottom of a device card. Shows nothing while the level is not known.
const props = defineProps<{ level: unknown }>();

const battery = computed(() => {
  if (typeof props.level !== 'number') {
    return null;
  }

  const level = Math.max(0, Math.min(100, Math.round(props.level)));
  // Material icons exist for every 10 %: mdi-battery-10 … mdi-battery-90, then mdi-battery when full
  const step = Math.round(level / 10) * 10;

  return {
    level,
    icon: step >= 100 ? 'mdi-battery' : step <= 0 ? 'mdi-battery-alert-variant-outline' : `mdi-battery-${step}`,
    color: level <= 10 ? 'error' : level <= 30 ? 'warning' : undefined,
  };
});
</script>

<template>
  <template v-if="battery !== null">
    <v-divider class="mt-4" />
    <v-footer class="px-0 mt-4 mx-1">
      <v-row align="center" no-gutters>
        <v-spacer />
        <v-col cols="auto">
          <v-tooltip location="left">
            <template #activator="{ props: tooltip }">
              <span v-bind="tooltip" data-battery>
                <v-icon :icon="battery.icon" :color="battery.color" />
                <span class="text-caption">{{ battery.level }}%</span>
              </span>
            </template>
            Battery level: {{ battery.level }}%
          </v-tooltip>
        </v-col>
      </v-row>
    </v-footer>
  </template>
</template>
