/**
 * Automations made of rules, as saved and as run by the server
 * (src/automation/rules/rules.ts there: both describe the same format).
 */
const FORMAT = 'slvctrl-rules';

export const RULES_EXTENSION = '.rules.json';

export type Scalar = string | number | boolean;

export type NumberSource =
  | number
  | { random: [number, number] }
  | { reading: { device: string; attribute: string; from: [number, number]; to: [number, number] } };

export type ReadingOp = 'above' | 'below' | 'is' | 'not' | 'contains';

export type Trigger =
  | { type: 'start' }
  | { type: 'stop' }
  | { type: 'every'; seconds: number }
  | { type: 'connection'; device: string; is: boolean }
  | { type: 'reading'; device: string; attribute: string; op: ReadingOp | 'changes'; value?: Scalar; forSeconds?: number }
  | { type: 'event'; device: string; event: string };

export type Condition =
  | { type: 'reading'; device: string; attribute: string; op: ReadingOp; value: Scalar }
  | { type: 'connection'; device: string; is: boolean }
  | { type: 'chance'; percent: number };

export type Conditions = { match: 'all' | 'any'; list: Condition[] };

export type ParamValue = Scalar | NumberSource;

export type ActionStep = { type: 'action'; device: string; action: string; params: Record<string, ParamValue> };
export type RepeatStep = { type: 'repeat'; times?: number; while?: Conditions; steps: Step[] };

export type Step =
  | ActionStep
  | { type: 'wait'; seconds: NumberSource }
  | RepeatStep
  | { type: 'choose'; if: Conditions; then: Step[]; else: Step[] }
  | { type: 'log'; text: string }
  | { type: 'stop' };

export type Rule = {
  id: string;
  name: string;
  enabled: boolean;
  whenBusy: 'ignore' | 'restart';
  when: Trigger[];
  if: Conditions;
  then: Step[];
};

export type RulesDocument = {
  format: typeof FORMAT;
  version: 1;
  devices: Record<string, { name: string }>;
  rules: Rule[];
};

// ---- What the server says each device offers (GET /automation/devices) ----

export type Option = { value: string | number; label: string };

export type Reading = {
  name: string;
  label: string;
  type: 'number' | 'choice' | 'boolean' | 'text';
  unit?: string;
  min?: number;
  max?: number;
  options?: Option[];
};

export type ActionParam = {
  id: string;
  label: string;
  help?: string;
  type: 'number' | 'choice' | 'boolean' | 'text' | 'color';
  default?: Scalar;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: Option[];
};

export type DeviceAction = { id: string; label: string; description?: string; icon?: string; params: ActionParam[] };

export type AutomationDevice = {
  id: string;
  name: string;
  readings: Reading[];
  actions: DeviceAction[];
  events: { id: string; label: string }[];
};

// ---- Making and reading documents ----

export const noConditions = (): Conditions => ({ match: 'all', list: [] });

export const newRule = (name: string): Rule => ({
  // Not crypto.randomUUID(): browsers only have it on https pages and localhost
  id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
  name,
  enabled: true,
  whenBusy: 'ignore',
  when: [],
  if: noConditions(),
  then: [],
});

export const emptyRules = (): string =>
  serializeRules({ format: FORMAT, version: 1, devices: {}, rules: [] });

export const serializeRules = (document: RulesDocument): string => `${JSON.stringify(document, null, 2)}\n`;

/** Returns null for a script, or for rules this version cannot open. */
export function parseRules(content: string): RulesDocument | null {
  if (!content.trimStart().startsWith('{')) {
    return null;
  }

  try {
    const parsed = JSON.parse(content) as Partial<RulesDocument>;

    return parsed.format === FORMAT && parsed.version === 1 && Array.isArray(parsed.rules)
      ? { format: FORMAT, version: 1, devices: parsed.devices ?? {}, rules: parsed.rules }
      : null;
  } catch {
    return null;
  }
}

/** The value a param starts with when an action is picked. */
export function initialParam(param: ActionParam): Scalar {
  if (param.default !== undefined) {
    return param.default;
  }

  switch (param.type) {
    case 'number':
      return param.min ?? 0;
    case 'choice':
      return param.options?.[0]?.value ?? '';
    case 'boolean':
      return false;
    case 'color':
      return '255,255,255';
    case 'text':
      return '';
  }
}

export const opsFor = (reading: Reading | undefined): { value: ReadingOp; title: string }[] => {
  switch (reading?.type) {
    case 'boolean':
      return [{ value: 'is', title: 'is' }];
    case 'choice':
      return [{ value: 'is', title: 'is' }, { value: 'not', title: 'is not' }];
    case 'text':
      return [{ value: 'is', title: 'is' }, { value: 'not', title: 'is not' }, { value: 'contains', title: 'contains' }];
    default:
      return [
        { value: 'above', title: 'is above' },
        { value: 'below', title: 'is below' },
        { value: 'is', title: 'is exactly' },
        { value: 'not', title: 'is not' },
      ];
  }
};

/** What a reading is compared to when it has just been picked. */
export function initialComparison(reading: Reading): { op: ReadingOp; value: Scalar } {
  switch (reading.type) {
    case 'number':
      return {
        op: 'above',
        value: reading.min !== undefined && reading.max !== undefined ? Math.round((reading.min + reading.max) / 2) : 0,
      };
    case 'choice':
      return { op: 'is', value: reading.options?.[0]?.value ?? '' };
    case 'boolean':
      return { op: 'is', value: true };
    case 'text':
      return { op: 'is', value: '' };
  }
}

function collectSteps(steps: Step[], visit: (id: string) => void): void {
  const visitConditions = (conditions: Conditions | undefined) =>
    conditions?.list.forEach((condition) => { if ('device' in condition) visit(condition.device); });
  const visitValue = (value: ParamValue) => {
    if (typeof value === 'object' && 'reading' in value) visit(value.reading.device);
  };

  for (const step of steps) {
    if (step.type === 'action') {
      visit(step.device);
      Object.values(step.params).forEach(visitValue);
    } else if (step.type === 'wait') {
      visitValue(step.seconds);
    } else if (step.type === 'repeat') {
      visitConditions(step.while);
      collectSteps(step.steps, visit);
    } else if (step.type === 'choose') {
      visitConditions(step.if);
      collectSteps([...step.then, ...step.else], visit);
    }
  }
}

/** Ids of the devices the rules use, wherever they are named. */
export function usedDevices(rules: Rule[]): Set<string> {
  const ids = new Set<string>();
  const visit = (id: string) => { if (id !== '') ids.add(id); };

  for (const rule of rules) {
    for (const item of [...rule.when, ...rule.if.list]) {
      if ('device' in item) visit(item.device);
    }
    collectSteps(rule.then, visit);
  }

  return ids;
}

/** One line telling what sets a trigger off, for a folded rule. */
export function describeTrigger(trigger: Trigger, find: (id: string) => AutomationDevice | undefined): string {
  if (trigger.type === 'start') return 'the automation starts';
  if (trigger.type === 'stop') return 'the automation stops';
  if (trigger.type === 'every') return `every ${trigger.seconds} s`;

  const device = find(trigger.device);
  const name = device?.name ?? '…';

  if (trigger.type === 'connection') {
    return `${name} ${trigger.is ? 'connects' : 'disconnects'}`;
  }
  if (trigger.type === 'event') {
    return `${name}: ${device?.events.find(({ id }) => id === trigger.event)?.label ?? '…'}`;
  }

  const reading = device?.readings.find((candidate) => candidate.name === trigger.attribute);
  const label = `${name}: ${reading?.label ?? (trigger.attribute || '…')}`;

  if (trigger.op === 'changes') return `${label} changes`;

  const value = reading?.type === 'boolean'
    ? (trigger.value ? 'yes' : 'no')
    : (reading?.options?.find((option) => option.value === trigger.value)?.label ?? trigger.value ?? '…');
  const op = opsFor(reading).find((candidate) => candidate.value === trigger.op)?.title ?? trigger.op;

  return `${label} ${op} ${value}${reading?.unit ? ` ${reading.unit}` : ''}`;
}
