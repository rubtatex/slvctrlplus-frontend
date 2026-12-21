# Changelog

Changes made on this fork, on top of the upstream `main` ("Add BLE support (#46)").
They need the matching server branch: several pages call routes the upstream server does not have.

## Unreleased

### Integrations page (new)

- A catalogue of devices and virtual tools, sorted by name, with a search that also finds brands and keywords. One click on **Set up** adds the connection the device needs.
- One card per state: **Official** badge for what comes from the SlvCtrl+ project, **Community** badge with the version for integrations installed on the server, and a state badge (Running, Waiting for device, Connected, Needs restart, Active).
- Integrations installed on the server are listed with the rest, from what their `slvctrlplus.json` says (name, version, description, icon, connection, devices, keywords). A **Needs internet** badge shows on those that declare it.
- A project can be added from a GitHub address; what it connects through is read from its manifest.
- Buttplug.io is one card, with the brands it supports and a link to the full list. Warnings when Intiface or Piper is missing on the server, a button to install the Intiface engine, and a **Scan now** button.
- The connections themselves are in a folded "Connections" section.

### Automations

- A rule editor (when / only if / then), usable on a phone: pick a device, an action and its settings in lists. The actions come from the devices, those of integrations included. Values can be random or follow a reading, changes can be gradual, and steps can wait, repeat or depend on a condition.
- New automations are rules, or code. Those made with the block editor (Blockly) still open and run in it, but new ones cannot be created.
- The reason is shown when an automation cannot run.

### Mission Control

- Cards can be rearranged, and the order is kept.
- A device shows the name given to it under Devices.
- New cards with a shared layout for e-stim units: vertical level bars (drag, + and −, keyboard), a stop or pause button, settings below.
  - **E-Stim Systems 2B**: level bars, Stop, the mode as "Pattern", Pulse Feel and Pulse PWM, high power mode, battery.
- **Cards described by integrations**: an integration installed on the server says in its manifest what the card of each of its devices holds (level bars with limits, buttons, drop-downs with pictures, sliders, meters, readings, conditions), and the app draws it with its own blocks. No device of an integration is known to the app any more: the DG-LAB cards (Coyote, Civet, Opossum), first written here, are now described by the DG-LAB integration (0.2.0 or later). Format in `docs/device-cards.md`.
- **Community patterns** on the 2B card and on described cards of supported devices, when the xtoys.app patterns integration is installed on the server: a list with search, sorting and a picture of each pattern, what is playing with its progress, and why a pattern stopped by itself.
- Buttplug.io devices: sliders in percent with readable names, battery shown like on the other cards.
- Devices whose integration marks them as having nothing to drive are not shown here.

### Devices page

- A device can be renamed.
- Readings and set-up of devices that are not controlled from Mission Control (sensor values, Opossum buttons, Civet zero and display flip), and what Buttplug.io reports about a device.

### Settings

- Tabs: user interface, server (server URL, system health, which moved here from its own page).
- Theme: light, dark or automatic.

### Raspberry Pi

- `VITE_BACKEND_PORT`, given when building, makes the app look for the server on the host it was opened on, so the first visit does not ask for an address. The Raspberry Pi installation script uses it.
- The Integrations page gives the command to run when the server is not allowed to use Bluetooth.

### Other

- The integrations page no longer sticks to the bottom of the window when it has few cards.
- `blockly` added to the dependencies.

### Not verified

- Described cards were checked with the simulated devices of the DG-LAB integration, not on real hardware.
- The 2B card was tried on a real 2B for community patterns only.
