<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type Device from '@/model/devices/Device';
import { useCommunityPatternsStore } from '@/stores/communityPatterns';
import type { CommunityPattern } from '@/stores/communityPatterns';
import LevelSparkline from '@/components/device/LevelSparkline.vue';

// Community patterns for one device: what is playing, and a list to pick another from.
// Shows nothing when the server has no pattern integration or cannot play on this device.
const props = defineProps<{ device: Device }>();

const store = useCommunityPatternsStore();
const entry = computed(() => store.devices[props.device.deviceId]);
const playing = computed(() => entry.value?.playing ?? null);

let unwatch: (() => void) | undefined;
onMounted(() => {
  unwatch = store.watch();
});
onBeforeUnmount(() => unwatch?.());

// --- The list ---
const open = ref(false);
const search = ref('');
const sort = ref('rating');
const channels = ref<1 | 2>(2);
const patterns = ref<CommunityPattern[]>([]);
const nextOffset = ref<number | null>(null);
const loading = ref(false);
const listError = ref<string | null>(null);
const actionError = ref<string | null>(null);
const starting = ref<string | null>(null);
// Answers of an earlier search must not land in a newer one
let request = 0;

const sorts = [
  { title: 'Best rated', value: 'rating' },
  { title: 'Most popular', value: 'popularity' },
  { title: 'Newest', value: 'date' },
];

async function load(more = false): Promise<void> {
  const mine = ++request;

  loading.value = true;
  listError.value = null;
  try {
    const result = await store.list({
      deviceId: props.device.deviceId,
      channels: channels.value,
      search: search.value,
      sort: sort.value,
      offset: more ? nextOffset.value ?? 0 : 0,
    });

    if (mine !== request) {
      return;
    }
    patterns.value = more ? [...patterns.value, ...result.patterns] : result.patterns;
    nextOffset.value = result.nextOffset;
  } catch (e) {
    if (mine === request) {
      listError.value = e instanceof Error ? e.message : String(e);
    }
  } finally {
    if (mine === request) {
      loading.value = false;
    }
  }
}

function show(): void {
  channels.value = (entry.value?.channels ?? 1) >= 2 ? 2 : 1;
  actionError.value = null;
  open.value = true;
  if (patterns.value.length === 0) {
    void load();
  }
}

let searchTimer: number | undefined;
watch(search, () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => void load(), 400);
});
watch([sort, channels], () => void load());

async function play(pattern: CommunityPattern): Promise<void> {
  starting.value = pattern.id;
  actionError.value = null;
  try {
    await store.play(props.device.deviceId, pattern.id);
    open.value = false;
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : String(e);
  } finally {
    starting.value = null;
  }
}

async function stop(): Promise<void> {
  actionError.value = null;
  try {
    await store.stop(props.device.deviceId);
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : String(e);
  }
}

function clock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);

  return `${minutes}:${String(whole % 60).padStart(2, '0')}`;
}

const unsupported = (pattern: CommunityPattern): string => (pattern.type?.startsWith('script')
  ? 'A program for the xtoys player: cannot be played here'
  : 'Cannot be played here');
</script>

<template>
  <div v-if="entry" class="community" data-community-patterns>
    <div v-if="playing" class="d-flex align-center ga-2" data-community-playing>
      <div class="flex-grow-1" style="min-width: 0">
        <div class="text-body-2 text-truncate">
          <v-icon size="small" icon="mdi-earth" class="mr-1" />{{ playing.name }}
        </div>
        <v-progress-linear
          :model-value="(playing.position / playing.duration) * 100"
          color="primary"
          height="4"
          rounded
          class="my-1"
          :aria-label="`Position in ${playing.name}`"
        />
        <div class="text-caption text-medium-emphasis">
          {{ clock(playing.position) }} / {{ clock(playing.duration) }}<template v-if="playing.loop"> · loops</template>
          <template v-if="playing.ceilings"> · up to {{ playing.ceilings.join(' / ') }}</template>
        </div>
      </div>
      <v-btn icon="mdi-stop" size="small" color="error" variant="tonal" aria-label="Stop the pattern" data-community-stop @click="stop" />
    </div>
    <v-btn v-else block variant="tonal" prepend-icon="mdi-earth" data-community-open @click="show">
      Community patterns
    </v-btn>
    <p v-if="playing && entry.mode === 'ceiling'" class="text-caption text-medium-emphasis mt-1">
      Moving a level stops the pattern.
    </p>
    <p v-if="!playing && entry.interrupted" class="text-caption text-warning mt-1 mb-0" data-community-interrupted>
      {{ entry.interrupted.name }} stopped:
      {{ entry.interrupted.reason === 'taken over' ? 'a level was moved by hand' : entry.interrupted.reason }}
    </p>
    <v-alert v-if="actionError && !open" type="error" variant="tonal" density="compact" class="mt-2" closable @click:close="actionError = null">
      {{ actionError }}
    </v-alert>

    <v-dialog v-model="open" max-width="680" scrollable>
      <v-card data-community-dialog>
        <v-card-title class="d-flex align-center">
          Community patterns
          <v-spacer />
          <v-btn icon="mdi-close" variant="text" size="small" aria-label="Close" @click="open = false" />
        </v-card-title>
        <v-card-subtitle>
          From xtoys.app, for {{ device.deviceName }}
        </v-card-subtitle>
        <div class="px-4 pt-3">
          <div class="d-flex flex-wrap ga-2 align-center">
            <v-text-field
              v-model="search"
              label="Search"
              prepend-inner-icon="mdi-magnify"
              density="compact"
              variant="outlined"
              hide-details
              clearable
              style="min-width: 180px"
              data-community-search
              @click:clear="search = ''"
            />
            <v-select
              v-model="sort"
              :items="sorts"
              label="Sort"
              density="compact"
              variant="outlined"
              hide-details
              style="max-width: 170px"
            />
            <v-btn-toggle v-if="entry.channels >= 2" v-model="channels" mandatory density="compact" variant="outlined" divided aria-label="Channels of the pattern">
              <v-btn :value="2" size="small">2 channels</v-btn>
              <v-btn :value="1" size="small">1 channel</v-btn>
            </v-btn-toggle>
          </div>
          <p v-if="entry.mode === 'ceiling'" class="text-caption text-medium-emphasis mt-2 mb-0" data-community-ceiling-note>
            A pattern plays up to the levels set on the card when it starts, in Continuous mode, and ends at zero. Set them first.
          </p>
          <p v-else class="text-caption text-medium-emphasis mt-2 mb-0">
            A pattern plays inside the intensity set on the card, which it does not change.
          </p>
          <v-alert v-if="actionError" type="error" variant="tonal" density="compact" class="mt-2" data-community-error>
            {{ actionError }}
          </v-alert>
        </div>
        <v-card-text class="pt-2" style="min-height: 240px">
          <v-alert v-if="listError" type="warning" variant="tonal" density="compact" data-community-list-error>
            {{ listError }}
          </v-alert>
          <v-list v-else lines="two" density="compact" class="pa-0">
            <v-list-item v-for="pattern in patterns" :key="pattern.id" class="px-0" :data-community-pattern="pattern.id">
              <v-list-item-title class="text-wrap">{{ pattern.name }}</v-list-item-title>
              <v-list-item-subtitle>
                <template v-if="pattern.author">{{ pattern.author }} · </template>
                <template v-if="pattern.rating !== null">★ {{ pattern.rating.toFixed(1) }}<template v-if="pattern.ratings"> ({{ pattern.ratings }})</template> · </template>
                <template v-if="pattern.playable">
                  {{ clock(pattern.duration ?? 0) }}<template v-if="pattern.loop"> · loops</template><template v-if="pattern.setsFrequency && entry.frequency !== false"> · sets the frequency</template>
                </template>
                <template v-else>{{ unsupported(pattern) }}</template>
              </v-list-item-subtitle>
              <div v-if="pattern.preview" class="d-flex flex-column ga-1 mt-1">
                <LevelSparkline v-for="(levels, index) in pattern.preview" :key="index" :levels="levels" :width="220" :height="14" />
              </div>
              <template #append>
                <v-btn
                  icon="mdi-play"
                  size="small"
                  color="primary"
                  variant="tonal"
                  :disabled="!pattern.playable || (starting !== null && starting !== pattern.id)"
                  :loading="starting === pattern.id"
                  :aria-label="`Play ${pattern.name}`"
                  data-community-play
                  @click="play(pattern)"
                />
              </template>
            </v-list-item>
          </v-list>
          <p v-if="!loading && !listError && patterns.length === 0" class="text-body-2 text-medium-emphasis text-center my-6">
            No pattern found.
          </p>
          <div class="text-center mt-2">
            <v-progress-circular v-if="loading" indeterminate color="primary" size="28" />
            <v-btn v-else-if="nextOffset !== null && patterns.length > 0" variant="text" data-community-more @click="load(true)">Load more</v-btn>
          </div>
        </v-card-text>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.community {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  padding-top: 12px;
  margin-top: 8px;
}
</style>
