<div align="center">

<h1><img src="docs/banner.png" alt="SlvCtrl+ frontend: see, drive and automate your devices from one page" width="900"></h1>

[![Vue 3](https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white)](https://vuejs.org)
[![Vuetify 3](https://img.shields.io/badge/Vuetify-3-1867c0?logo=vuetify&logoColor=white)](https://vuetifyjs.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-dev%20server-646cff?logo=vite&logoColor=white)](https://vitejs.dev)

[Features](#features) · [Quick start](#quick-start) · [Integrations](#cards-described-by-integrations) · [Development](#development) · **[Documentation](https://github.com/rubtatex/slvctrlplus-doc)** · [Changelog](CHANGELOG.md)

</div>

> [!NOTE]
> This is a fork of [SlvCtrlPlus/slvctrlplus-frontend](https://github.com/SlvCtrlPlus/slvctrlplus-frontend).
> It adds an integrations catalogue, a rule editor for automations and new device cards, listed in
> the [changelog](CHANGELOG.md). Several pages need the matching
> [server fork](https://github.com/rubtatex/slvctrlplus-server): the upstream server does not have
> the routes they call.

## Features

<table>
<tr>
<td width="50%" valign="top">

### Mission Control with one card per connected device: an air valve, an ET-312, a DG-LAB Coyote 3.0, a DG-LAB Opossum and an E-Stim 2B

Every connected device gets a card. Cards can be **rearranged**, and the order is kept.

- Tall level bars with a limit that has to be unlocked before it moves
- Pause and stop buttons, patterns with a small animated picture
- Battery level, readings, meters
- Community patterns, when the pattern integration is installed

</td>
<td width="50%">

<img src="docs/screenshots/mission-control.png" alt="Mission Control with one card per connected device: an air valve, an ET-312, a DG-LAB Coyote 3.0, a DG-LAB Opossum and an E-Stim 2B">

</td>
</tr>
<tr>
<td valign="top">

### Integrations

A catalogue of what SlvCtrl+ can talk to. Find your device, press **Set up**, and the page
tells you what is left to do.

- Search by device, brand or keyword; filter by USB, Bluetooth or network
- Each card says whether the device is **really connected**
- Community integrations installed on the server are listed with their version
- A project can be added from its GitHub address

</td>
<td>

<img src="docs/screenshots/integrations.png" alt="Integrations page: a searchable catalogue of device cards with their connection state">

</td>
</tr>
<tr>
<td valign="top">

### Automations

Build an automation from **rules**: when something happens, only if a condition holds, then
act on devices. No code needed, but code is there too.

- When: a reading passes a value, a device connects, every few seconds, at the start or the stop
- Then: the actions each device offers, with their settings, at once or gradually
- Wait, repeat, choose; values that are random or follow a reading

</td>
<td>

<img src="docs/screenshots/automation.png" alt="Automation page: a rule that acts on two devices">

</td>
</tr>
<tr>
<td valign="top">

### Devices

Everything the server knows about each device, and what does not belong in a session.

- **Rename** a device; the name is used everywhere
- Live readings of devices that only measure
- Set-up actions kept out of Mission Control with one card per connected device: an air valve, an ET-312, a DG-LAB Coyote 3.0, a DG-LAB Opossum and an E-Stim 2B

</td>
<td>

<img src="docs/screenshots/devices.png" alt="Devices page: one card per device with its identifiers and live readings">

</td>
</tr>
</table>

Also: light, dark or automatic theme, and the health of the server machine under **Settings**.

## Quick start

**On a Raspberry Pi**, one script installs the server and this interface together: see the
**[installation page](https://github.com/rubtatex/slvctrlplus-doc/blob/main/setup/raspberry-pi.md)**.

To run it from the source:

You need a running [SlvCtrl+ server](https://github.com/rubtatex/slvctrlplus-server)
(it listens on `http://localhost:1337` by default).

```sh
git clone https://github.com/rubtatex/slvctrlplus-frontend.git
cd slvctrlplus-frontend
yarn install
yarn dev
```

Open the address Vite prints, enter the address of the server, and press **Connect**.
The interface is then in the menu at the top left.

## Supported devices

| Device | Connection | Card |
|---|---|---|
| SlvCtrl+ components (air valve, ET-312, Striker MK2, distance, display, Nogasm) | USB | Built in |
| E-Stim Systems 2B | USB | Built in |
| ZC95 | Network | Built in |
| Airotic | Bluetooth | Built in |
| Buttplug.io devices, through Intiface | Bluetooth | Generic, in percent |
| Virtual tools (display, random generator, text to speech) | none | Built in |
| Devices of a community integration | as it says | [Described by the integration](#cards-described-by-integrations) |

A device with no card of its own gets a generic one: one control per attribute.

## Cards described by integrations

An integration installed on the server can say what the card of each of its devices holds.
It ships **no interface code**: it names the blocks to use and the attributes they show, and
this app draws them like the rest of its cards, in both themes.

```json
{
  "levels": { "bars": [{ "label": "Channel A", "value": "strengthA", "limit": "limitA" }] },
  "body": [
    { "type": "toggle", "attribute": "paused", "off": { "label": "Pause" }, "on": { "label": "Resume" } },
    { "type": "slider", "attribute": "frequencyA", "label": "Frequency", "unit": "Hz", "steps": true }
  ],
  "battery": "battery"
}
```

Level bars, buttons, drop-downs with pictures, sliders, ranges, meters, readings, notes, rows,
groups and conditions are available. The full format is in
**[Cards described by an integration](https://github.com/rubtatex/slvctrlplus-doc/blob/main/integrations/device-cards.md)**.

The [DG-LAB integration](https://github.com/rubtatex/slvctrlplus-integration-dglab) is an
example: the Coyote, Civet and Opossum cards in the screenshots come from its manifest.

## Development

| Command | What it does |
|---|---|
| `yarn dev` | Development server with hot reload |
| `yarn build` | Type-check, then build for production into `dist/` |
| `yarn preview` | Serve the production build on port 5050 |
| `yarn lint` | ESLint |
| `yarn test:unit` | Unit tests (Vitest) |
| `yarn test:e2e` | End-to-end tests (Cypress), on the production build |

<details>
<summary><b>Where things are</b></summary>

| Path | Content |
|---|---|
| `src/views/` | One file per page |
| `src/components/device/control/` | The built-in device cards |
| `src/components/device/CardBlocks.vue` | The blocks a described card is made of |
| `src/model/deviceCard.ts` | The format of a described card |
| `src/automation/` | Automations: the format of rules, and the older block editor |
| `src/data/` | The integrations catalogue |
| `src/stores/` | Pinia stores (devices, settings, server connection) |
| `docs/` | Documentation and screenshots |

</details>

## Status

What has and has not been checked on real hardware is written at the end of each section of the
[changelog](CHANGELOG.md). In short: the cards described by integrations were checked with
simulated devices, and the E-Stim 2B card on a real 2B for community patterns only.

## Documentation

Installing, setting up devices, automations, integrations and the server API:
**[slvctrlplus-doc](https://github.com/rubtatex/slvctrlplus-doc)**. What changed in this fork is in the
[changelog](CHANGELOG.md).

## Related

- [slvctrlplus-server](https://github.com/rubtatex/slvctrlplus-server): the server this interface talks to
- [slvctrlplus-integration-dglab](https://github.com/rubtatex/slvctrlplus-integration-dglab): DG-LAB devices, as a community integration
- [SlvCtrlPlus](https://github.com/SlvCtrlPlus): the original project and its [documentation](https://github.com/SlvCtrlPlus/slvctrlplus-doc)

## Licence

See [LICENSE](LICENSE).
