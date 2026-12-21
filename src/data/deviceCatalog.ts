// What people own, as opposed to integrationCatalog which lists how the server talks to it.
// A device only names the integration it needs: the Integrations page sets that up for the user.

export type DeviceEntry = {
  id: string;
  name: string;
  maker: string;
  description: string;
  icon: string;
  // "type" of the source entry of integrationCatalog this device connects through
  integration: string;
  // How the device itself connects, when that differs from its integration: a Bluetooth toy
  // reached through Buttplug.io is Bluetooth for its owner, even if the server uses the network
  connection?: 'usb' | 'bluetooth' | 'network';
  // Type the server reports for this device once connected; left out when it cannot be told apart
  deviceType?: string;
  // Brand names found in the name of the connected device, for integrations that serve many
  // brands at once. An empty list stands for "none of the brands listed by the other entries".
  brandNames?: string[];
  // Every way the device can connect, when there are several; the filters match any of them
  connections?: ('usb' | 'bluetooth' | 'network')[];
  // Brands this entry covers: listed on its card and found by the search
  brands?: string[];
  // Where the complete list of supported toys is
  brandsUrl?: string;
  // Other words people may search for
  keywords?: string[];
  // Set for a device that comes from an integration installed on the server, not from this list
  installed?: {
    // Name and version of that integration
    integration: string;
    version?: string;
    // SVG markup of its icon
    icon?: string;
    // Why the server could not load it
    error?: string;
    // Loaded and working without anything to set up: it adds no connection of its own
    active?: boolean;
    // It fetches things from the internet and does not work offline
    needsInternet?: boolean;
    // A helper that needs no hardware: listed with the virtual tools
    virtual?: boolean;
  };
  // What is left to do by hand, in order
  steps: string[];
  docUrl?: string;
};

const docBase = 'https://github.com/SlvCtrlPlus/slvctrlplus-doc/blob/main/setup/device-support.md';

const usbComponentSteps = [
  'Plug the component into a USB port of the machine running the server.',
  'It shows up under Devices after a few seconds.',
];

const buttplugSteps = [
  'The server runs the Intiface engine itself. If it is not installed yet, an Install button appears here.',
  'Turn the toy on and keep it close to that machine, then press Scan now.',
  'The toy shows up under Devices once Intiface has found it.',
];

function component(id: string, name: string, deviceType: string, description: string, icon: string): DeviceEntry {
  return {
    id, name, deviceType, description, icon,
    maker: 'SlvCtrl+',
    integration: 'slvCtrlPlusSerial',
    keywords: ['diy', 'component', 'usb'],
    steps: usbComponentSteps,
  };
}

// A sample of what Buttplug.io drives: shown on its card and found by the search. The full,
// current list is on iostindex.com.
const buttplugBrands = [
  'Lovense', 'We-Vibe', 'Kiiroo', 'Satisfyer', 'Magic Motion', 'The Handy', 'Svakom', 'Lelo', 'Hismith',
  'Vorze', 'Aneros', 'MysteryVibe', 'Motorbunny', 'OhMiBod', 'Fleshlight', 'Lovehoney', 'Libo', 'Youou', 'Zalo',
];

export const deviceCatalog: DeviceEntry[] = [
  component('striker-mk2', 'Striker MK2', 'strikerMk2', 'SlvCtrl+ Striker MK2 component, with speed control.', 'mdi-sine-wave'),
  component('air-valve', 'Air valve', 'air_valve', 'SlvCtrl+ air valve component.', 'mdi-valve'),
  component('et312', 'ET312', 'et312', 'SlvCtrl+ component for the ET312 power box.', 'mdi-flash'),
  component('distance', 'Distance sensor', 'distance', 'SlvCtrl+ distance sensor component.', 'mdi-ruler'),
  component('nogasm', 'Nogasm', 'nogasm', 'SlvCtrl+ Nogasm component.', 'mdi-gauge'),
  component('display', 'Display component', 'display', 'SlvCtrl+ display component, a small physical screen.', 'mdi-monitor-small'),
  {
    id: 'slvctrl-other',
    name: 'Other SlvCtrl+ component',
    maker: 'DIY',
    description: 'Any other component that speaks the SlvCtrl+ protocol over USB, including home-made ones.',
    icon: 'mdi-chip',
    integration: 'slvCtrlPlusSerial',
    keywords: ['diy', 'arduino', 'esp32', 'usb', 'custom'],
    steps: usbComponentSteps,
  },
  {
    id: 'estim-2b',
    name: '2B',
    maker: 'E-Stim Systems',
    description: 'E-Stim Systems 2B power box, connected by USB.',
    icon: 'mdi-flash',
    integration: 'estim2bSerial',
    deviceType: 'estim2b',
    keywords: ['estim', 'e-stim', 'power box', 'usb'],
    steps: [
      'Turn the 2B on and let it boot completely.',
      'Then plug its USB cable into the machine running the server.',
      'It shows up under Devices after a few seconds.',
    ],
    docUrl: `${docBase}#e-stim-systems-2b`,
  },
  {
    id: 'zc95',
    name: 'ZC95',
    maker: 'CrashOverride85',
    description: 'ZC95 open source power box, connected by USB.',
    icon: 'mdi-flash',
    integration: 'zc95Serial',
    keywords: ['estim', 'e-stim', 'power box', 'usb'],
    steps: [
      'Plug the ZC95 into a USB port of the machine running the server.',
      'It shows up under Devices after a few seconds.',
    ],
    docUrl: `${docBase}#crashoverride85s-zc95`,
  },
  {
    id: 'airotic',
    name: 'Airotic',
    maker: 'Airotic',
    description: 'Airotic devices, connected over Bluetooth Low Energy.',
    icon: 'mdi-bluetooth',
    integration: 'airotic',
    keywords: ['bluetooth', 'ble'],
    steps: [
      'The machine running the server needs a Bluetooth adapter.',
      'Turn the device on and keep it close to that machine.',
      'It shows up under Devices once found.',
    ],
  },
  {
    id: 'buttplug',
    name: 'Buttplug.io toys',
    maker: 'Buttplug.io',
    description: 'Hundreds of Bluetooth toys from many brands, driven through Buttplug.io (Intiface).',
    icon: 'mdi-vibrate',
    integration: 'buttplugIoWebsocket',
    // Only Bluetooth toys are offered here, even though Buttplug.io knows other connections
    connection: 'bluetooth',
    brands: buttplugBrands,
    keywords: [
      'bluetooth', 'buttplug', 'intiface', 'wireless', 'toy', 'vibrator',
      'lush', 'hush', 'max', 'nora', 'edge', 'domi', 'gush', 'ferri', 'keon', 'onyx', 'handy',
    ],
    steps: buttplugSteps,
    docUrl: `${docBase}#buttplugio`,
    brandsUrl: 'https://iostindex.com/?filter0Availability=Available,DIY&filter1Connection=Bluetooth%202,Bluetooth%204%20LE&filter2ButtplugSupport=4',
  },
];
