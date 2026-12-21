# Cards described by an integration

An integration installed on the server can say what the Mission Control card of each of its
devices looks like. It does not ship any interface code: it names the building blocks to use and
the device attributes they show, and the app draws them like the rest of its cards.

The description is the `card` of a device in the integration's `slvctrlplus.json`. The device's
`model` must be the `type` of the devices the integration creates.

```json
{
  "devices": [
    {
      "name": "My device",
      "model": "myDeviceType",
      "card": {
        "levels": { "bars": [{ "label": "Channel A", "value": "strengthA", "limit": "limitA" }] },
        "body": [
          { "type": "toggle", "attribute": "paused", "off": { "label": "Pause" }, "on": { "label": "Resume" } }
        ],
        "battery": "battery"
      }
    }
  ]
}
```

A device with no `card` gets the generic card (one control per attribute).

## The card

| Field | What it does |
|---|---|
| `hidden` | `true`: nothing to drive, so no card in Mission Control. The readings are on the Devices page and usable in automations. |
| `elsewhere` | Attribute names left out of the card and shown on the Devices page instead (set-up actions, readings of the device's own buttons). |
| `levels.bars` | Tall bars on the left, one per level: `label`, `value` (a number attribute) and optionally `limit` (a number attribute the level cannot pass). With limits, the card gets a "Change limits" button. |
| `body` | The blocks next to (or under) the bars, top to bottom. |
| `battery` | The attribute holding the battery level, shown at the bottom. |
| `previews` | Pictures for the options of a `select`: `{ "<set>": { "<option label>": [levels 0-100, one per 0.1 s] } }`. |

## Blocks

Every block can have `when`, a condition: the block is only shown while it holds.

| `type` | Fields | Drawn as |
|---|---|---|
| `toggle` | `attribute` (yes/no), `on`, `off` (each `label`, `icon`, `color`), `size: "large"`, `variant: "tonal"` | A button that switches the attribute; `on` is its look while the attribute is true. |
| `zero` | `attributes`, `label`, `icon`, `color` | A button that sets all those attributes to zero. |
| `action` | `attribute` (write-only), `label`, `icon`, `color`, `disabledWhen` | A button that triggers the attribute. |
| `select` | `attribute` (list), `label`, `previews` (a set of the card's `previews`), `playingWhen` | A drop-down; a marker runs over the picture of the chosen option while `playingWhen` holds. |
| `slider` | `attribute` (number), `label`, `unit`, `steps` (adds − and +), `disabledWhen`, `disabledText` | A slider, with the bounds of the attribute. |
| `range` | `low`, `high` (numbers), `label`, `unit`, `help` | One slider with two ends. |
| `reading` | `attribute` (number), `unit`, `decimals` | The value written large. |
| `meter` | `attribute` (0-100), `label`, `color` | A horizontal bar. |
| `note` | `text` | A small line of text. |
| `row` | `blocks` | Blocks side by side. |
| `group` | `title`, `switch` (list attribute shown as a switch next to the title), `blocks` | Blocks under a title. |

Icons are Material Design Icons names (`mdi-pause`). Colours are the names of the app's theme
(`primary`, `success`, `warning`, `error`), so a card follows the light and dark themes.

## Conditions

```json
{ "attribute": "modeA", "is": 1 }
{ "attribute": "paused", "not": true }
{ "attribute": "patternA", "in": [1, 2] }
{ "attribute": "strengthA", "above": 0 }
{ "all": [ … ] }
{ "any": [ … ] }
```

## What to expect

- A block naming an attribute the device does not have is left out, and so is a block of a type
  this version of the app does not know. A card therefore still works with an older app, with
  less on it.
- A card cannot bring a control that is not in this list: the block has to be added to the app
  first (`src/components/device/CardBlocks.vue`).
- The description is passed on by the server as it is, up to 30 000 characters per device.
- Cards built into the app (E-Stim 2B, ZC95, …) win over a description for the same type.
