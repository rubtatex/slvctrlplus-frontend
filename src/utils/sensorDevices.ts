import type Device from '@/model/devices/Device';
import { useDeviceCardsStore } from '@/stores/deviceCards';

// What the integration of a device says about where it belongs (the "card" it describes, see
// model/deviceCard.ts). Nothing here knows about any device in particular.
function cardOf(device: Device) {
  const cards = useDeviceCardsStore();
  void cards.load();

  return cards.cardOf(device.type);
}

/**
 * Devices that only report readings: there is nothing to drive on them, so they get no card in
 * Mission Control. Their readings are shown on the Devices page and can be used in automations.
 */
export const isSensorOnly = (device: Device): boolean => cardOf(device)?.hidden === true;

/**
 * Whether an attribute of a device belongs on the Devices page: on devices that do have a card in
 * Mission Control, what is left out of it because it is not something to drive during a session
 * (readings of their own buttons, set-up actions).
 */
export function isOnDevicesPage(device: Device, attributeName: string): boolean {
  const card = cardOf(device);

  return card?.hidden === true || (Array.isArray(card?.elsewhere) && card.elsewhere.includes(attributeName));
}
