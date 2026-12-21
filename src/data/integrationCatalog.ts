export type IntegrationField = {
  key: string;
  label: string;
  type: 'text' | 'number' | 'boolean';
  default: string | number | boolean;
  hint?: string;
  required?: boolean;
  placeholder?: string;
};

export type IntegrationConnection = 'usb' | 'bluetooth' | 'network' | 'virtual';

export type IntegrationEntry = {
  // "source" entries are stored in deviceSources, "virtual" entries are known devices of the virtual source
  kind: 'source' | 'virtual';
  type: string;
  title: string;
  description: string;
  icon: string;
  // Ships with the official SlvCtrl+ server, as opposed to something added by the user
  official: boolean;
  connection: IntegrationConnection;
  // Whether it makes sense to add it more than once
  multiple: boolean;
  fields: IntegrationField[];
  // What the user has to do outside of SlvCtrl+ for it to work
  setup?: string;
  docUrl?: string;
};

export const VIRTUAL_SOURCE_TYPE = 'virtual';

const docBase = 'https://github.com/SlvCtrlPlus/slvctrlplus-doc/blob/main/setup/device-support.md';

export const connectionLabels: Record<IntegrationConnection, { label: string; icon: string }> = {
  usb: { label: 'USB', icon: 'mdi-usb' },
  bluetooth: { label: 'Bluetooth', icon: 'mdi-bluetooth' },
  network: { label: 'Network', icon: 'mdi-lan' },
  virtual: { label: 'Virtual', icon: 'mdi-cube-outline' },
};

export const integrationCatalog: IntegrationEntry[] = [
  {
    kind: 'source',
    type: 'slvCtrlPlusSerial',
    title: 'SlvCtrl+ components',
    description: 'Official and DIY SlvCtrl+ components connected by USB.',
    icon: 'mdi-chip',
    official: true,
    connection: 'usb',
    multiple: false,
    fields: [],
    setup: 'Plug the component into a USB port of the machine running the server. It is detected after a few seconds.',
  },
  {
    kind: 'source',
    type: 'buttplugIoWebsocket',
    title: 'Buttplug.io',
    description: 'Hundreds of toys supported by Buttplug.io, through the Intiface engine.',
    icon: 'mdi-connection',
    official: true,
    connection: 'network',
    multiple: true,
    fields: [
      {
        key: 'managedEngine',
        label: 'Run Intiface on this server',
        type: 'boolean',
        default: true,
        hint: 'The server starts and stops the Intiface engine by itself. Turn off to use an Intiface Central you run yourself.',
      },
      {
        key: 'address',
        label: 'Intiface address',
        type: 'text',
        default: '127.0.0.1:12345',
        placeholder: '127.0.0.1:12345',
        hint: 'Only used when the option above is off: host and port of your own Intiface',
        required: true,
      },
      {
        key: 'autoScan',
        label: 'Scan for devices automatically',
        type: 'boolean',
        default: true,
      },
      {
        key: 'useDeviceNameAsId',
        label: 'Identify devices by their name',
        type: 'boolean',
        default: false,
        hint: 'Enable if a device is seen as a new one each time it reconnects',
      },
    ],
    setup: 'The server runs the Intiface engine itself. The machine needs Bluetooth for Bluetooth toys.',
    docUrl: `${docBase}#buttplugio`,
  },
  {
    kind: 'source',
    type: 'estim2bSerial',
    title: 'E-Stim Systems 2B',
    description: 'E-Stim Systems 2B power box connected by USB.',
    icon: 'mdi-flash',
    official: true,
    connection: 'usb',
    multiple: false,
    fields: [],
    setup: 'Turn the 2B on and let it boot completely, then plug in the USB cable.',
    docUrl: `${docBase}#e-stim-systems-2b`,
  },
  {
    kind: 'source',
    type: 'zc95Serial',
    title: 'ZC95',
    description: 'CrashOverride85\'s ZC95 e-stim box connected by USB.',
    icon: 'mdi-flash-outline',
    official: true,
    connection: 'usb',
    multiple: false,
    fields: [],
    setup: 'Turn the ZC95 on and let it boot completely, then plug in the USB cable.',
    docUrl: `${docBase}#crashoverride85s-zc95`,
  },
  {
    kind: 'source',
    type: 'airotic',
    title: 'Airotic',
    description: 'Airotic devices connected over Bluetooth Low Energy.',
    icon: 'mdi-bluetooth-connect',
    official: true,
    connection: 'bluetooth',
    multiple: false,
    fields: [],
    setup: 'The machine running the server needs a Bluetooth adapter. Turn the device on and keep it close.',
  },
  {
    kind: 'virtual',
    type: 'display',
    title: 'Display',
    description: 'A virtual screen that automation scripts can write text to.',
    icon: 'mdi-monitor',
    official: true,
    connection: 'virtual',
    multiple: true,
    fields: [],
  },
  {
    kind: 'virtual',
    type: 'randomGenerator',
    title: 'Random generator',
    description: 'Produces random numbers in a range, to use as an input in automation scripts.',
    icon: 'mdi-dice-multiple',
    official: true,
    connection: 'virtual',
    multiple: true,
    fields: [
      { key: 'min', label: 'Minimum', type: 'number', default: 0, required: true },
      { key: 'max', label: 'Maximum', type: 'number', default: 100, required: true },
    ],
  },
  {
    kind: 'virtual',
    type: 'tts',
    title: 'Text to speech',
    description: 'Speaks text aloud with the voices of the operating system.',
    icon: 'mdi-account-voice',
    official: true,
    connection: 'virtual',
    multiple: true,
    fields: [
      {
        key: 'voice',
        label: 'Voice',
        type: 'text',
        default: '',
        hint: 'Name of a system voice. Leave empty for the default one.',
      },
    ],
    setup: 'The machine running the server needs a speaker.',
  },
  {
    kind: 'virtual',
    type: 'piper',
    title: 'Piper text to speech',
    description: 'Speaks text aloud with Piper neural voices, fully offline.',
    icon: 'mdi-bullhorn',
    official: true,
    connection: 'virtual',
    multiple: true,
    fields: [
      {
        key: 'model',
        label: 'Voice model file',
        type: 'text',
        default: '',
        placeholder: '/home/pi/piper/en_US-lessac-medium.onnx',
        hint: 'Path to a Piper .onnx voice model on the server',
        required: true,
      },
      {
        key: 'binary',
        label: 'Piper executable',
        type: 'text',
        default: '',
        hint: 'Path to the piper executable. Leave empty if it is on the PATH.',
      },
    ],
    setup: 'Piper and a voice model must be installed on the machine running the server.',
  },
];
