import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as En from 'blockly/msg/en';
import { javascriptGenerator, Order } from 'blockly/javascript';

export type DeviceOption = { id: string; name: string };
export type AttributeOption = { name: string; label: string };

/**
 * Live data and UI hooks the blocks need. The block editor component fills this in,
 * so that dropdowns always list the devices and attributes currently known.
 */
export const blockContext: {
  devices: () => DeviceOption[];
  attributes: (deviceId: string | null) => AttributeOption[];
  editCode: (code: string, done: (code: string) => void) => void;
} = {
  devices: () => [],
  attributes: () => [],
  editCode: () => {},
};

export const EVENT_DEVICE = '__event__';
export const ANY_DEVICE = '__any__';

const HUE_EVENTS = 42;
const HUE_DEVICES = 165;
const HUE_ADVANCED = 290;

// Names the generated script relies on; user variables and functions must not reuse them
const RESERVED_WORDS = 'eventDevice,notification,devices,onEvent,onStart,onStop,console,device';

/** Dropdown that keeps a saved value even when it is not (or no longer) in its option list. */
class LenientDropdown extends Blockly.FieldDropdown {
  private source: (() => [string, string][]) | undefined;

  private unknownLabel: ((value: string) => string) | undefined;

  private pendingValue: string | null = null;

  public constructor(source: () => [string, string][], unknownLabel: (value: string) => string) {
    super(() => [['', '']]);
    this.source = source;
    this.unknownLabel = unknownLabel;
    // The parent constructor picked its value from the placeholder list above
    const first = source()[0];
    if (first) {
      this.setValue(first[1]);
    }
  }

  public override getOptions(): Blockly.MenuOption[] {
    if (this.source === undefined || this.unknownLabel === undefined) {
      return [['', '']];
    }

    const options = this.source();
    const current = this.pendingValue ?? this.getValue();

    if (typeof current === 'string' && current !== '' && !options.some((option) => option[1] === current)) {
      options.push([this.unknownLabel(current), current]);
    }

    return options.length > 0 ? options : [['', '']];
  }

  protected override doClassValidation_(newValue?: string): string | null {
    if (typeof newValue !== 'string') {
      return null;
    }

    this.pendingValue = newValue;

    return newValue;
  }

  protected override doValueUpdate_(newValue: string): void {
    super.doValueUpdate_(newValue);
    this.pendingValue = null;
  }
}

/** Text field holding raw code, edited in a dialog rather than inline. */
class CodeField extends Blockly.FieldTextInput {
  protected override showEditor_(): void {
    blockContext.editCode(this.getValue() ?? '', (code) => this.setValue(code));
  }

  protected override getText_(): string | null {
    const lines = (this.getValue() ?? '').split('\n');
    const first = lines[0] ?? '';

    return lines.length > 1 ? `${first} …` : first;
  }
}

const deviceOptions = (first: [string, string]) => (): [string, string][] => [
  first,
  ...blockContext.devices().map((device): [string, string] => [device.name, device.id]),
];

const unknownDeviceLabel = (id: string): string => `Unknown device (${id.slice(0, 8)})`;

const deviceField = (first: [string, string]): Blockly.FieldDropdown =>
  new LenientDropdown(deviceOptions(first), unknownDeviceLabel);

const attributeField = (block: Blockly.Block): Blockly.FieldDropdown =>
  new LenientDropdown(
    () => {
      const deviceId = block.getFieldValue('DEVICE') as string | null;
      const options = blockContext
        .attributes(deviceId === EVENT_DEVICE ? null : deviceId)
        .map((attribute): [string, string] => [attribute.label, attribute.name]);

      return options.length > 0 ? options : [['(no attribute)', '']];
    },
    (name) => name,
  );

const attributeProperties: [string, string][] = [
  ['value', 'value'],
  ['label', 'label'],
  ['type', 'type'],
  ['access (ro/rw/wo)', 'modifier'],
  ['name', 'name'],
];

const quote = (text: string): string => javascriptGenerator.quote_(text);

const deviceExpression = (deviceId: string): string =>
  deviceId === EVENT_DEVICE ? 'eventDevice' : `devices.getById(${quote(deviceId)})`;

const statements = (block: Blockly.Block): string => javascriptGenerator.statementToCode(block, 'DO');

let registered = false;

export function registerBlocks(): void {
  if (registered) {
    return;
  }
  registered = true;

  Blockly.setLocale(En as unknown as Record<string, string>);
  javascriptGenerator.addReservedWords(RESERVED_WORDS);

  // ---- Events ----

  Blockly.Blocks['slv_on_start'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('when the automation starts');
      this.appendStatementInput('DO');
      this.setColour(HUE_EVENTS);
      this.setTooltip('Runs once, when you press run.');
    },
  };
  javascriptGenerator.forBlock['slv_on_start'] = (block) =>
    `onStart(async () => {\n  eventDevice = null;\n  notification = null;\n${statements(block)}});\n`;

  Blockly.Blocks['slv_on_stop'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('when the automation stops');
      this.appendStatementInput('DO');
      this.setColour(HUE_EVENTS);
      this.setTooltip('Runs once, when you press stop. Use it to switch things off.');
    },
  };
  javascriptGenerator.forBlock['slv_on_stop'] = (block) =>
    `onStop(async () => {\n  eventDevice = null;\n  notification = null;\n${statements(block)}});\n`;

  const deviceFilter = (block: Blockly.Block): string => {
    const deviceId = block.getFieldValue('DEVICE') as string;

    return deviceId === ANY_DEVICE ? '' : `  if (device.getDeviceId !== ${quote(deviceId)}) return;\n`;
  };

  Blockly.Blocks['slv_on_device_event'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField('when')
        .appendField(deviceField(['any device', ANY_DEVICE]), 'DEVICE')
        .appendField(
          new Blockly.FieldDropdown([
            ['sends new data', 'deviceRefreshed'],
            ['connects', 'deviceConnected'],
            ['disconnects', 'deviceDisconnected'],
          ]),
          'EVENT',
        );
      this.appendStatementInput('DO');
      this.setColour(HUE_EVENTS);
      this.setTooltip('Runs each time this happens. Inside, "the event device" is the device it happened to.');
    },
  };
  javascriptGenerator.forBlock['slv_on_device_event'] = (block) =>
    `onEvent(${quote(block.getFieldValue('EVENT') as string)}, async (device) => {\n`
    + deviceFilter(block)
    + `  eventDevice = device;\n  notification = null;\n${statements(block)}});\n`;

  Blockly.Blocks['slv_on_notification'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField('when')
        .appendField(deviceField(['any device', ANY_DEVICE]), 'DEVICE')
        .appendField('sends a notification');
      this.appendStatementInput('DO');
      this.setColour(HUE_EVENTS);
      this.setTooltip('Runs each time a device sends a notification. Inside, use the notification blocks to read it.');
    },
  };
  javascriptGenerator.forBlock['slv_on_notification'] = (block) =>
    `onEvent('deviceNotification', async (device, deviceNotification) => {\n`
    + deviceFilter(block)
    + `  eventDevice = device;\n  notification = deviceNotification;\n${statements(block)}});\n`;

  // ---- Devices: simple blocks with dropdowns ----

  Blockly.Blocks['slv_get_attribute'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField(new Blockly.FieldDropdown(attributeProperties), 'PROP')
        .appendField('of')
        .appendField(attributeField(this), 'ATTR')
        .appendField('on')
        .appendField(deviceField(['the event device', EVENT_DEVICE]), 'DEVICE');
      this.setOutput(true, null);
      this.setColour(HUE_DEVICES);
      this.setTooltip('Reads an attribute of a device. Gives nothing if the device is not connected.');
    },
  };
  javascriptGenerator.forBlock['slv_get_attribute'] = (block) => [
    `(await ${deviceExpression(block.getFieldValue('DEVICE') as string)}`
    + `?.getAttribute(${quote(block.getFieldValue('ATTR') as string)}))?.${block.getFieldValue('PROP')}`,
    Order.MEMBER,
  ];

  Blockly.Blocks['slv_set_attribute'] = {
    init(this: Blockly.Block) {
      this.appendValueInput('VALUE')
        .appendField('set')
        .appendField(attributeField(this), 'ATTR')
        .appendField('on')
        .appendField(deviceField(['the event device', EVENT_DEVICE]), 'DEVICE')
        .appendField('to');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour(HUE_DEVICES);
      this.setTooltip('Changes an attribute of a device. Does nothing if the device is not connected.');
    },
  };
  javascriptGenerator.forBlock['slv_set_attribute'] = (block, generator) => {
    const value = generator.valueToCode(block, 'VALUE', Order.NONE) || 'null';

    return `await ${deviceExpression(block.getFieldValue('DEVICE') as string)}`
      + `?.setAttribute(${quote(block.getFieldValue('ATTR') as string)}, ${value});\n`;
  };

  // ---- Devices: values, to combine with loops and variables ----

  Blockly.Blocks['slv_event_device'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('the event device');
      this.setOutput(true, 'Device');
      this.setColour(HUE_DEVICES);
      this.setTooltip('The device that triggered the current "when" block.');
    },
  };
  javascriptGenerator.forBlock['slv_event_device'] = () => ['eventDevice', Order.ATOMIC];

  Blockly.Blocks['slv_device'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField('device')
        .appendField(
          new LenientDropdown(
            () => {
              const options = blockContext.devices().map((device): [string, string] => [device.name, device.id]);

              return options.length > 0 ? options : [['(no device)', '']];
            },
            unknownDeviceLabel,
          ) as Blockly.FieldDropdown,
          'DEVICE',
        );
      this.setOutput(true, 'Device');
      this.setColour(HUE_DEVICES);
      this.setTooltip('A specific device. Gives nothing while it is not connected.');
    },
  };
  javascriptGenerator.forBlock['slv_device'] = (block) => [
    `devices.getById(${quote(block.getFieldValue('DEVICE') as string)})`,
    Order.FUNCTION_CALL,
  ];

  Blockly.Blocks['slv_all_devices'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('all connected devices');
      this.setOutput(true, 'Array');
      this.setColour(HUE_DEVICES);
      this.setTooltip('The list of connected devices. Use it with a "for each item" loop.');
    },
  };
  javascriptGenerator.forBlock['slv_all_devices'] = () => ['devices.getAll()', Order.FUNCTION_CALL];

  Blockly.Blocks['slv_device_property'] = {
    init(this: Blockly.Block) {
      this.appendValueInput('DEVICE')
        .setCheck('Device')
        .appendField(
          new Blockly.FieldDropdown([
            ['name', 'getDeviceName'],
            ['id', 'getDeviceId'],
          ]),
          'PROP',
        )
        .appendField('of');
      this.setOutput(true, 'String');
      this.setColour(HUE_DEVICES);
    },
  };
  javascriptGenerator.forBlock['slv_device_property'] = (block, generator) => [
    `${generator.valueToCode(block, 'DEVICE', Order.MEMBER) || 'null'}?.${block.getFieldValue('PROP')}`,
    Order.MEMBER,
  ];

  Blockly.Blocks['slv_device_connected'] = {
    init(this: Blockly.Block) {
      this.appendValueInput('DEVICE').setCheck('Device');
      this.appendDummyInput().appendField('is connected');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour(HUE_DEVICES);
    },
  };
  javascriptGenerator.forBlock['slv_device_connected'] = (block, generator) => [
    `${generator.valueToCode(block, 'DEVICE', Order.EQUALITY) || 'null'} != null`,
    Order.EQUALITY,
  ];

  Blockly.Blocks['slv_get_attribute_of'] = {
    init(this: Blockly.Block) {
      this.appendValueInput('NAME')
        .setCheck('String')
        .appendField(new Blockly.FieldDropdown(attributeProperties), 'PROP')
        .appendField('of attribute');
      this.appendValueInput('DEVICE').setCheck('Device').appendField('on');
      this.setInputsInline(true);
      this.setOutput(true, null);
      this.setColour(HUE_DEVICES);
      this.setTooltip('Reads an attribute by name on any device value, for example inside a loop.');
    },
  };
  javascriptGenerator.forBlock['slv_get_attribute_of'] = (block, generator) => {
    const device = generator.valueToCode(block, 'DEVICE', Order.MEMBER) || 'null';
    const name = generator.valueToCode(block, 'NAME', Order.NONE) || `''`;

    return [`(await ${device}?.getAttribute(${name}))?.${block.getFieldValue('PROP')}`, Order.MEMBER];
  };

  Blockly.Blocks['slv_set_attribute_of'] = {
    init(this: Blockly.Block) {
      this.appendValueInput('NAME').setCheck('String').appendField('set attribute');
      this.appendValueInput('DEVICE').setCheck('Device').appendField('on');
      this.appendValueInput('VALUE').appendField('to');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour(HUE_DEVICES);
      this.setTooltip('Changes an attribute by name on any device value, for example inside a loop.');
    },
  };
  javascriptGenerator.forBlock['slv_set_attribute_of'] = (block, generator) => {
    const device = generator.valueToCode(block, 'DEVICE', Order.MEMBER) || 'null';
    const name = generator.valueToCode(block, 'NAME', Order.NONE) || `''`;
    const value = generator.valueToCode(block, 'VALUE', Order.NONE) || 'null';

    return `await ${device}?.setAttribute(${name}, ${value});\n`;
  };

  // ---- Notifications ----

  Blockly.Blocks['slv_notification_type'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('notification type');
      this.setOutput(true, 'String');
      this.setColour(HUE_EVENTS);
      this.setTooltip('The type of the notification that triggered the current "when" block.');
    },
  };
  javascriptGenerator.forBlock['slv_notification_type'] = () => ['notification?.type', Order.MEMBER];

  Blockly.Blocks['slv_notification_data'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('notification data');
      this.setOutput(true, null);
      this.setColour(HUE_EVENTS);
      this.setTooltip('Everything the notification carries. Use "get ... from" to read one entry.');
    },
  };
  javascriptGenerator.forBlock['slv_notification_data'] = () => ['notification?.data', Order.MEMBER];

  Blockly.Blocks['slv_object_get'] = {
    init(this: Blockly.Block) {
      this.appendValueInput('KEY').setCheck('String').appendField('get');
      this.appendValueInput('OBJECT').appendField('from');
      this.setInputsInline(true);
      this.setOutput(true, null);
      this.setColour(HUE_EVENTS);
      this.setTooltip('Reads one entry of some data, for example of the notification data.');
    },
  };
  javascriptGenerator.forBlock['slv_object_get'] = (block, generator) => {
    const object = generator.valueToCode(block, 'OBJECT', Order.MEMBER) || 'null';
    const key = generator.valueToCode(block, 'KEY', Order.NONE) || `''`;

    return [`${object}?.[${key}]`, Order.MEMBER];
  };

  // ---- Advanced ----

  Blockly.Blocks['slv_log'] = {
    init(this: Blockly.Block) {
      this.appendValueInput('VALUE')
        .appendField('log')
        .appendField(
          new Blockly.FieldDropdown([
            ['message', 'log'],
            ['info', 'info'],
            ['warning', 'warn'],
            ['error', 'error'],
            ['debug', 'debug'],
            ['trace', 'trace'],
          ]),
          'LEVEL',
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour(HUE_ADVANCED);
      this.setTooltip('Writes to the automation log, which you can open while the automation runs.');
    },
  };
  javascriptGenerator.forBlock['slv_log'] = (block, generator) =>
    `console.${block.getFieldValue('LEVEL')}(${generator.valueToCode(block, 'VALUE', Order.NONE) || `''`});\n`;

  Blockly.Blocks['slv_code_statement'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('run code').appendField(new CodeField(''), 'CODE');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour(HUE_ADVANCED);
      this.setTooltip('Runs JavaScript you write yourself, for anything the blocks do not cover.');
    },
  };
  javascriptGenerator.forBlock['slv_code_statement'] = (block) => {
    const code = (block.getFieldValue('CODE') as string).trim();

    return code === '' ? '' : `${code}\n`;
  };

  Blockly.Blocks['slv_code_value'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('code').appendField(new CodeField(''), 'CODE');
      this.setOutput(true, null);
      this.setColour(HUE_ADVANCED);
      this.setTooltip('The result of a JavaScript expression you write yourself.');
    },
  };
  javascriptGenerator.forBlock['slv_code_value'] = (block) => {
    const code = (block.getFieldValue('CODE') as string).trim();

    return [code === '' ? 'undefined' : `(${code})`, Order.ATOMIC];
  };

  patchBuiltInGenerators();
}

/**
 * The stock generators assume a browser page and synchronous code. Scripts run in a sandbox
 * without window, and reading or writing an attribute is asynchronous.
 */
function patchBuiltInGenerators(): void {
  const generator = javascriptGenerator;

  // "print" would call window.alert, which does not exist in the sandbox
  generator.forBlock['text_print'] = (block, gen) =>
    `console.log(${gen.valueToCode(block, 'TEXT', Order.NONE) || `''`});\n`;

  // User functions may contain attribute blocks, so they have to be async and awaited
  const makeDefinitionsAsync = (): void => {
    const definitions = (generator as unknown as { definitions_: Record<string, string> }).definitions_;

    for (const [key, code] of Object.entries(definitions)) {
      if (key.startsWith('%')) {
        definitions[key] = code.replace(/^((?:\/\/.*\n|\/\*[\s\S]*?\*\/\n)*)function /, '$1async function ');
      }
    }
  };

  for (const type of ['procedures_defreturn', 'procedures_defnoreturn']) {
    const original = generator.forBlock[type];
    if (original === undefined) continue;

    generator.forBlock[type] = (block, gen) => {
      const result = original(block, gen);
      makeDefinitionsAsync();

      return result;
    };
  }

  const callReturn = generator.forBlock['procedures_callreturn'];
  if (callReturn !== undefined) {
    generator.forBlock['procedures_callreturn'] = (block, gen) => {
      const result = callReturn(block, gen);
      const code = Array.isArray(result) ? result[0] : String(result);

      return [`(await ${code})`, Order.ATOMIC];
    };
  }

  const callNoReturn = generator.forBlock['procedures_callnoreturn'];
  if (callNoReturn !== undefined) {
    generator.forBlock['procedures_callnoreturn'] = (block, gen) => `await ${String(callNoReturn(block, gen))}`;
  }
}

let cachedThemes: { dark: Blockly.Theme; light: Blockly.Theme } | null = null;

/** Themes can only be defined once, however often the editor is opened. */
export function getThemes(): { dark: Blockly.Theme; light: Blockly.Theme } {
  if (cachedThemes !== null) {
    return cachedThemes;
  }

  cachedThemes = {
    dark: Blockly.Theme.defineTheme('slvctrl-dark', {
      name: 'slvctrl-dark',
      base: Blockly.Themes.Zelos,
      componentStyles: {
        workspaceBackgroundColour: '#121212',
        toolboxBackgroundColour: '#1e1e1e',
        toolboxForegroundColour: '#e0e0e0',
        flyoutBackgroundColour: '#262626',
        flyoutForegroundColour: '#cccccc',
        flyoutOpacity: 0.97,
        scrollbarColour: '#6b6b6b',
        scrollbarOpacity: 0.5,
        insertionMarkerColour: '#ffffff',
        insertionMarkerOpacity: 0.3,
        cursorColour: '#d0d0d0',
      },
    }),
    light: Blockly.Theme.defineTheme('slvctrl-light', {
      name: 'slvctrl-light',
      base: Blockly.Themes.Zelos,
      componentStyles: {
        workspaceBackgroundColour: '#fafafa',
        toolboxBackgroundColour: '#eeeeee',
        toolboxForegroundColour: '#222222',
        flyoutBackgroundColour: '#e4e4e4',
        flyoutForegroundColour: '#333333',
        flyoutOpacity: 0.97,
      },
    }),
  };

  return cachedThemes;
}
