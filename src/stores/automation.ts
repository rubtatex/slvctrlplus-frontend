import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type AutomationScript from '../model/AutomationScript';
import {apiFetch} from '@/utils/apiFetch';
import { emptyRules } from '@/automation/rules/model';

export type AutomationKind = 'rules' | 'code';

const defaultCode = `// To access any device you can use the global variable "devices" -> devices.getById("{device uuid}")

onStart(async () => {
    // This function will fire once when your script starts.
    // You can initialize variables or set device attributes here.
});

onStop(async () => {
    // This function will fire once when your script stops.
    // You can clean up any resources or reset device attributes here.
});

onEvent('deviceConnected', async (device: Device) => {
    // This function will be called when a new device was connected to SlvCtrl+
});

onEvent('deviceDisconnected', async (device: Device) => {
    // This function will be called when a device was disconnected from SlvCtrl+
});

onEvent('deviceRefreshed', async (device: Device) => {
    // This function will be called when new data has been pulled from a device
});

onEvent('deviceNotification', async (device: Device, notification: DeviceNotification) => {
    // This function will be called when a device sends a notification
});
`;

export const useAutomationStore = defineStore('automation', () => {
    // State
    const scripts = ref<AutomationScript[]>([]);
    const currentScriptName = ref<string | null>(null);
    const currentCode = ref<string>(emptyRules());
    const scriptRunning = ref(false);
    const runningSince = ref<Date | null>(null);
    const logMessages = ref<string[]>([]);

    // Getter (computed)
    const scriptList = computed(() => Object.values(scripts.value));

    // Actions
    function init() {
        apiFetch(`/automation/status`)
            .then((response) => response.json())
            .then((data) => {
                runningSince.value = new Date(data.runningSince);
                scriptRunning.value = data.running;
            })
            .catch(console.log);
    }

    async function fetchScripts(): Promise<AutomationScript[]> {
        const response = await apiFetch(`/automation/scripts`);
        if (response.status !== 200) {
            throw new Error(`Could not fetch scripts: ${response.statusText}`);
        }
        const data = await response.json();
        scripts.value = [];
        data.items.forEach((v: AutomationScript) => {
            scripts.value.push(v);
        });
        console.log('List of scripts updated');
        return scripts.value;
    }

    async function fetchScript(scriptName: string): Promise<string> {
        currentScriptName.value = scriptName;

        const response = await apiFetch(`/automation/scripts/${scriptName}`);
        if (response.status !== 200) {
            throw new Error(`Could not fetch script ${scriptName}: ${response.statusText}`);
        }
        const data = await response.text();
        currentCode.value = data;
        console.log(`Script loaded: ${currentScriptName.value}`);
        return data;
    }

    async function saveScript(): Promise<void> {
        if (!currentScriptName.value) throw new Error('No script selected to save');

        const response = await apiFetch(`/automation/scripts/${currentScriptName.value}`, {
            headers: { 'Content-Type': 'text/plain' },
            method: 'POST',
            body: currentCode.value,
        });
        if (response.status !== 201) {
            throw new Error(`Could not save script "${currentScriptName.value}": ${response.statusText}`);
        }
    }

    async function deleteScript(scriptName: string): Promise<void> {
        const response = await apiFetch(`/automation/scripts/${scriptName}`, {
            headers: { 'Content-Type': 'text/plain' },
            method: 'DELETE',
        });
        if (response.status !== 204) {
            throw new Error(`Could not delete script "${scriptName}": ${response.statusText}`);
        }
    }

    async function runScript(): Promise<void> {
        // Before asking: the first lines can arrive ahead of the answer
        logMessages.value = [];

        const response = await apiFetch(`/automation/run`, {
            headers: { 'Content-Type': 'text/plain' },
            method: 'POST',
            body: currentCode.value,
        });
        if (response.status !== 200) {
            // 400 comes with what to fix, in words meant for the user
            const reason = response.status === 400 ? await response.text() : '';
            throw new Error(reason || `Could not run script: ${response.statusText}`);
        }
        scriptRunning.value = true;

        const data = await response.json();
        runningSince.value = new Date(data.runningSince);
        scriptRunning.value = data.running;
    }

    async function stopScript(): Promise<void> {
        const response = await apiFetch(`/automation/stop`);
        if (response.status !== 200) {
            throw new Error(`Could not stop script: ${response.statusText}`);
        }
        scriptRunning.value = false;
    }

    function getDefaultCode(kind: AutomationKind = 'rules'): string {
        return kind === 'rules' ? emptyRules() : defaultCode;
    }

    return {
        // state
        scripts,
        currentScriptName,
        currentCode,
        scriptRunning,
        runningSince,
        logMessages,
        // getters
        scriptList,
        // actions
        init,
        fetchScripts,
        fetchScript,
        saveScript,
        deleteScript,
        runScript,
        stopScript,
        getDefaultCode,
    };
});
