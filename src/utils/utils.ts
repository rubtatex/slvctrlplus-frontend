import type {BoolDeviceAttribute, FloatDeviceAttribute, IntDeviceAttribute, IntRangeDeviceAttribute, ListDeviceAttribute, StrDeviceAttribute} from '@/model/devices/Device';

type StringKey<T> = Extract<keyof T, string>;

export const getTypedKeys = <T extends object>(obj: T): (StringKey<T>)[] => {
    return Object.keys(obj) as StringKey<T>[];
}


export const deepMergeReactive = <T extends object>(target: T, source: Partial<T>): void => {
    for (const key of getTypedKeys(source)) {
        const sourceVal = source[key];
        const targetVal = target[key];

        if (Array.isArray(sourceVal)) {
            // Replace arrays entirely (not deep merge)
            (target as { [K in keyof T]: T[K] })[key] = sourceVal as T[typeof key];
        } else if (
            sourceVal &&
            typeof sourceVal === 'object' &&
            !Array.isArray(sourceVal) &&
            targetVal &&
            typeof targetVal === 'object' &&
            !Array.isArray(targetVal)
        ) {
            deepMergeReactive(targetVal, sourceVal as Partial<typeof targetVal>);
        } else if (sourceVal !== undefined) {
            (target as { [K in keyof T]: T[K] })[key] = sourceVal as T[typeof key];
        }
    }
}

type RequiredKeys<T> = {
    [K in keyof T]-?: Exclude<T[K], undefined>
};

export function typedEntries<T extends object>(obj: T, removeUndefinedAttributes?: false): [keyof T, T[keyof T]][];
export function typedEntries<T extends object>(obj: T, removeUndefinedAttributes: true): Array<[keyof RequiredKeys<T>, RequiredKeys<T>[keyof RequiredKeys<T>]]>;
export function typedEntries<T extends object>(obj: T, removeUndefinedAttributes = false): [keyof T, T[keyof T]][] {
    const entries = Object.entries(obj) as [keyof T, T[keyof T]][];
    if (removeUndefinedAttributes) {
        return entries.filter(([, value]) => value !== undefined);
    }
    return entries;
}

export const isIntRangeDeviceAttribute = (obj: object): obj is IntRangeDeviceAttribute => {
    return hasType(obj, 'range');
}

export const isListDeviceAttribute = (obj: object): obj is ListDeviceAttribute<number | string, number | string> => {
    return hasType(obj, 'list');
}

export const isStringDeviceAttribute = (obj: object): obj is StrDeviceAttribute => {
    return hasType(obj, 'str');
}

export const isIntDeviceAttribute = (obj: object): obj is IntDeviceAttribute => {
    return hasType(obj, 'int');
}

export const isFloatDeviceAttribute = (obj: object): obj is FloatDeviceAttribute => {
    return hasType(obj, 'float');
}

export const isBoolDeviceAttribute = (obj: object): obj is BoolDeviceAttribute => {
    return hasType(obj, 'bool');
}

export const hasType = (obj: unknown, expectedType: string): boolean => {
    return (
        typeof obj === 'object' &&
        obj !== null &&
        'type' in obj &&
        obj.type === expectedType
    );
}

// crypto.randomUUID() only exists in secure contexts, and the app is often served over plain http on a local network
export function generateUuid(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
