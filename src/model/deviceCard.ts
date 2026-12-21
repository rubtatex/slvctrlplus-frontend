import type Device from '@/model/devices/Device';

// How an integration describes the card of one of its devices ("card" of a device in its
// slvctrlplus.json). The integration says what goes on the card; this app draws it with its own
// building blocks. Everything here comes from a file written by someone else: nothing is
// trusted to be there or to have the right type, and what is not understood is left out.

/** A test on the attributes of the device. */
export type CardCondition =
  | { attribute: string; is?: unknown; not?: unknown; in?: unknown[]; above?: number }
  | { all: CardCondition[] }
  | { any: CardCondition[] };

type Common = { when?: CardCondition };
type Look = { label?: string; icon?: string; color?: string };

export type CardBlock = Common & (
  // A button that switches a yes/no attribute; "on" is how it looks while the attribute is true
  | { type: 'toggle'; attribute: string; on?: Look; off?: Look; size?: 'large'; variant?: 'flat' | 'tonal' }
  // A button that sets every listed attribute to zero
  | { type: 'zero'; attributes: string[]; label?: string; icon?: string; color?: string }
  // A button that triggers a write-only attribute
  | { type: 'action'; attribute: string; label?: string; icon?: string; color?: string; disabledWhen?: CardCondition }
  // A choice in a list attribute, as a drop-down, with a small picture of each option if "previews"
  // names an entry of the card's previews
  | { type: 'select'; attribute: string; label?: string; previews?: string; playingWhen?: CardCondition }
  // A number attribute as a slider; "steps" adds − and + buttons
  | { type: 'slider'; attribute: string; label?: string; unit?: string; steps?: boolean; disabledWhen?: CardCondition; disabledText?: string }
  // Two number attributes as the two ends of one slider
  | { type: 'range'; low: string; high: string; label?: string; unit?: string; help?: string }
  // A number attribute written large
  | { type: 'reading'; attribute: string; unit?: string; decimals?: number }
  // A 0-100 attribute as a bar
  | { type: 'meter'; attribute: string; label?: string; color?: string }
  | { type: 'note'; text: string }
  // Blocks side by side
  | { type: 'row'; blocks: CardBlock[] }
  // Blocks under a title, with a list attribute as a switch next to it if "switch" is given
  | { type: 'group'; title?: string; switch?: string; blocks: CardBlock[] }
);

export type CardLevelBar = { label?: string; value: string; limit?: string };

export type DeviceCardDescription = {
  // Nothing to drive: no card in Mission Control, its readings are on the Devices page
  hidden?: boolean;
  // Attributes left out of the card and shown on the Devices page instead
  elsewhere?: string[];
  // Tall bars on the left of the card, one per level; a level with a "limit" cannot pass it
  levels?: { bars: CardLevelBar[] };
  body?: CardBlock[];
  // The attribute holding the battery level, shown at the bottom
  battery?: string;
  // Pictures for the options of a "select": levels (0-100) per 0.1 s, by option label
  previews?: Record<string, Record<string, number[]>>;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a condition holds for a device. A condition that makes no sense does not hold. */
export function holds(condition: unknown, device: Device): boolean {
  if (!isRecord(condition)) {
    return false;
  }
  if (Array.isArray(condition.all)) {
    return condition.all.every((part) => holds(part, device));
  }
  if (Array.isArray(condition.any)) {
    return condition.any.some((part) => holds(part, device));
  }
  if (typeof condition.attribute !== 'string') {
    return false;
  }

  const value = (device.attributes as Record<string, { value?: unknown } | undefined>)[condition.attribute]?.value;

  if ('is' in condition) {
    return value === condition.is;
  }
  if ('not' in condition) {
    return value !== condition.not;
  }
  if (Array.isArray(condition.in)) {
    return condition.in.includes(value);
  }
  if (typeof condition.above === 'number') {
    return typeof value === 'number' && value > condition.above;
  }

  return false;
}

/** The description, if it looks like one. */
export function asCard(value: unknown): DeviceCardDescription | null {
  return isRecord(value) ? value as DeviceCardDescription : null;
}

/** The blocks of a list that have a type, the only thing the renderer relies on. */
export function blocksOf(value: unknown): CardBlock[] {
  return (Array.isArray(value) ? value : []).filter((block): block is CardBlock => isRecord(block) && typeof block.type === 'string');
}
