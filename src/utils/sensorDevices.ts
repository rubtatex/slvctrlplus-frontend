import type Device from '@/model/devices/Device';

// Devices that only report readings: there is nothing to drive on them, so they get no card in
// Mission Control. Their readings are shown on the Devices page and can be used in automations.
const SENSOR_ONLY_TYPES = new Set(['dgLabPawprint']);

export const isSensorOnly = (device: Device): boolean => SENSOR_ONLY_TYPES.has(device.type);

// On devices that do have a card in Mission Control, what is left out of it because it is not
// something to drive during a session: readings of their own buttons, set-up actions. These are
// shown on the Devices page instead.
const DEVICES_PAGE_ATTRIBUTES: Record<string, string[]> = {
  dgLabOpossum: ['buttons'],
  dgLabCivet: ['resetPressure', 'flipDisplay'],
};

/** Whether an attribute of a device belongs on the Devices page. */
export const isOnDevicesPage = (device: Device, attributeName: string): boolean =>
  isSensorOnly(device) || (DEVICES_PAGE_ATTRIBUTES[device.type] ?? []).includes(attributeName);
