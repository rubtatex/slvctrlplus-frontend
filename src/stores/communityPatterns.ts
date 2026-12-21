import { defineStore } from 'pinia';
import { computed, reactive, ref } from 'vue';
import { apiFetch } from '@/utils/apiFetch';

// Community patterns (xtoys.app), served by an integration installed on the server. Without
// that integration nothing of this shows up anywhere.
const BASE = '/integrations/xtoysPatterns';
const POLL_PLAYING_MS = 1000;
const POLL_IDLE_MS = 8000;

export type PlayingPattern = {
  id: string;
  name: string;
  duration: number;
  loop: boolean;
  position: number;
  // The levels the pattern plays up to, on devices whose only setting is the level itself
  ceilings?: number[];
};

export type PatternDevice = {
  // 'ceiling': the pattern plays up to the levels set when it starts. 'modulate': it plays inside
  // the intensity of the device, which stays where it is.
  mode: 'modulate' | 'ceiling';
  part: string;
  channels: number;
  // Whether the frequency of a pattern is played, or only its levels. Absent: it is.
  frequency?: boolean;
  playing: PlayingPattern | null;
  // Why the last pattern ended, when nobody asked for it. Absent with older versions.
  interrupted?: { name: string; reason: string } | null;
};

export type CommunityPattern = {
  id: string;
  name: string;
  description: string | null;
  author: string | null;
  type: string | null;
  rating: number | null;
  ratings: number | null;
  popularity: number | null;
  playable: boolean;
  duration?: number;
  loop?: boolean;
  channels?: number;
  setsFrequency?: boolean;
  preview?: number[][];
};

export type PatternQuery = { deviceId: string; channels: 1 | 2; search: string; sort: string; offset: number };

async function errorOf(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: unknown };

    return typeof body.error === 'string' ? body.error : `The server answered ${response.status}`;
  } catch {
    return `The server answered ${response.status}`;
  }
}

export const useCommunityPatternsStore = defineStore('communityPatterns', () => {
  const devices = reactive<Record<string, PatternDevice>>({});
  // null until the server has been asked once
  const available = ref<boolean | null>(null);
  let watchers = 0;
  let timer: number | undefined;

  const anythingPlaying = computed(() => Object.values(devices).some((device) => device.playing !== null));

  async function refresh(): Promise<void> {
    try {
      const response = await apiFetch(`${BASE}/state`);

      if (!response.ok) {
        available.value = false;
        return;
      }

      const body = await response.json() as { devices: Record<string, PatternDevice> };

      for (const id of Object.keys(devices)) {
        if (!(id in body.devices)) {
          delete devices[id];
        }
      }
      Object.assign(devices, body.devices);
      available.value = true;
    } catch {
      available.value = false;
    }
  }

  function schedule(): void {
    window.clearTimeout(timer);
    if (watchers > 0) {
      timer = window.setTimeout(() => {
        void refresh().finally(schedule);
      }, anythingPlaying.value ? POLL_PLAYING_MS : POLL_IDLE_MS);
    }
  }

  // Called by each card that shows patterns, for as long as it is on screen
  function watch(): () => void {
    watchers += 1;
    if (watchers === 1) {
      void refresh().finally(schedule);
    }

    return () => {
      watchers -= 1;
      if (watchers === 0) {
        window.clearTimeout(timer);
      }
    };
  }

  async function list(query: PatternQuery): Promise<{ patterns: CommunityPattern[]; nextOffset: number | null }> {
    const params = new URLSearchParams({
      deviceId: query.deviceId,
      channels: String(query.channels),
      sort: query.sort,
      offset: String(query.offset),
      ...(query.search.trim() !== '' && { search: query.search.trim() }),
    });
    const response = await apiFetch(`${BASE}/patterns?${params.toString()}`);

    if (!response.ok) {
      throw new Error(await errorOf(response));
    }

    return await response.json() as { patterns: CommunityPattern[]; nextOffset: number | null };
  }

  async function post(path: string, body: object): Promise<void> {
    const response = await apiFetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(await errorOf(response));
    }

    await refresh();
    schedule();
  }

  const play = (deviceId: string, patternId: string): Promise<void> => post('/play', { deviceId, patternId });
  const stop = (deviceId: string): Promise<void> => post('/stop', { deviceId });

  return { devices, available, watch, refresh, list, play, stop };
});
