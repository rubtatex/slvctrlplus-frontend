import type { InjectionKey } from 'vue';
import type { RulesDocument } from '@/automation/rules/model';

/** Names saved with the rules, for devices this browser has never seen. */
export const savedNamesKey: InjectionKey<() => RulesDocument['devices']> = Symbol('savedNames');
