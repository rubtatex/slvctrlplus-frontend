import { describe, expect, it } from 'vitest';
import { describeTrigger, emptyRules, newRule, parseRules, serializeRules, usedDevices } from '../model';
import type { AutomationDevice, Rule } from '../model';

const toy: AutomationDevice = {
  id: 't', name: 'Toy', actions: [], events: [{ id: 'press', label: 'Pressed' }],
  readings: [
    { name: 'p', label: 'Pressure', type: 'number', unit: 'kPa' },
    { name: 'm', label: 'Mode', type: 'choice', options: [{ value: 0, label: 'Off' }] },
  ],
};

describe('rules', () => {
  it('reads what it writes, and leaves scripts alone', () => {
    const empty = parseRules(emptyRules())!;
    expect(empty.rules).toEqual([]);
    expect(parseRules(serializeRules(empty))).toEqual(empty);
    expect(parseRules('onStart(() => {});')).toBeNull();
    expect(parseRules('{ "format": "other" }')).toBeNull();
    expect(parseRules('{ not json')).toBeNull();
  });

  it('finds every device used, however deep', () => {
    const condition = (device: string) => ({ match: 'all' as const, list: [{ type: 'connection' as const, device, is: true }] });
    const rule: Rule = {
      ...newRule('r'),
      when: [{ type: 'event', device: 'a', event: 'x' }],
      if: condition('b'),
      then: [{
        type: 'repeat',
        while: condition('c'),
        steps: [{
          type: 'choose',
          if: condition('d'),
          then: [{ type: 'action', device: 'e', action: 'x', params: { v: { reading: { device: 'f', attribute: 'p', from: [0, 1], to: [0, 1] } } } }],
          else: [{ type: 'action', device: '', action: '', params: {} }],
        }],
      }],
    };
    expect([...usedDevices([rule])].sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('describes triggers in words', () => {
    const find = (id: string) => (id === 't' ? toy : undefined);
    expect(describeTrigger({ type: 'reading', device: 't', attribute: 'p', op: 'above', value: 20 }, find)).toBe('Toy: Pressure is above 20 kPa');
    expect(describeTrigger({ type: 'reading', device: 't', attribute: 'm', op: 'is', value: 0 }, find)).toBe('Toy: Mode is Off');
    expect(describeTrigger({ type: 'event', device: 't', event: 'press' }, find)).toBe('Toy: Pressed');
    expect(describeTrigger({ type: 'connection', device: 'gone', is: false }, find)).toBe('… disconnects');
  });
});
