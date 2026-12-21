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

- A block editor (Blockly) to build an automation by drag and drop, next to the code editor. It covers the functions scripts can use.

### Mission Control

- Cards can be rearranged, and the order is kept.
- A device shows the name given to it under Devices.
- New cards with a shared layout for e-stim units: vertical level bars (drag, + and −, keyboard), a stop or pause button, settings below.
  - **E-Stim Systems 2B**: level bars, Stop, the mode as "Pattern", Pulse Feel and Pulse PWM, high power mode, battery.
  - **DG-LAB Coyote 2.0 / 3.0**: level bars with a limit that can be unlocked, Pause, per channel a Standard / Shock mode, built-in patterns with an animated preview, frequency.
  - **DG-LAB Civet**: pressure, pressure range, pressure and arousal meters.
  - **DG-LAB Opossum**: two level bars, Stop, Pause, vibration.
- **Community patterns** on the Coyote, 2B and Opossum cards, when the xtoys.app patterns integration is installed on the server: a list with search, sorting and a picture of each pattern, what is playing with its progress, and why a pattern stopped by itself.
- Buttplug.io devices: sliders in percent with readable names, battery shown like on the other cards.
- Devices that only measure (DG-LAB Pawprint) are not shown here.

### Devices page

- A device can be renamed.
- Readings and set-up of devices that are not controlled from Mission Control (sensor values, Opossum buttons, Civet zero and display flip), and what Buttplug.io reports about a device.

### Settings

- Tabs: user interface, server (server URL, system health, which moved here from its own page).
- Theme: light, dark or automatic.

### Other

- The integrations page no longer sticks to the bottom of the window when it has few cards.
- `blockly` added to the dependencies.

### Not verified

- DG-LAB cards were built on simulated devices. A real Coyote 3.0 connects; its controls have not been tried on it yet.
- The 2B card was tried on a real 2B for community patterns only.
