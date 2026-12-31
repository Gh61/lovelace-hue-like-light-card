# Migration from 1.x to 2.0

What to check in your dashboards and themes when you update the Hue-Like Light Card from version 1.x to 2.0.

## Home Assistant version

**Who is affected:** Home Assistant older than 2026.5.2.

Update Home Assistant first, HACS doesn't install version 2.0 on an older one. Home Assistant 2026.9 or newer is recommended, the card is tested on it.

## Theme with only `--paper-card-background-color`

**Who is affected:** themes that set the card background only by the old `paper-card-background-color`.

Home Assistant doesn't use this variable for the card background anymore and version 2.0 ignores it too. Use `card-background-color` (or `ha-card-background`) in the theme.

## Click and hold actions

**Who is affected:** cards with `onClickAction`, `offClickAction`, `onHoldAction`, `offHoldAction` (and their `...Data` options).

These options are deprecated. They still work in 2.0 (with a warning in the browser console), but they will be removed in a future version. Replace them with the [actions](../README.md#actions), which use the same syntax as other Home Assistant cards:

| 1.x | 2.0 |
|---|---|
| `onClickAction` + `onClickData` | `on_tap_action` |
| `offClickAction` + `offClickData` | `off_tap_action` |
| `onHoldAction` + `onHoldData` | `on_hold_action` |
| `offHoldAction` + `offHoldData` | `off_hold_action` |

The names of the actions stay the same, only `default` is gone - leave the option out instead. The data are part of the action (`scene` for the `scene` action, `entity` for `more-info`).

The `scene` action without a scene (e.g. `offClickAction: scene` without `offClickData`) now shows an error on the card. In 1.x the card was shown and only the click failed.

Before:
```yaml
type: custom:hue-like-light-card
entity: light.living_room
offClickAction: scene
offClickData:
  scene: scene.evening
onClickAction: turn-off
```

After:
```yaml
type: custom:hue-like-light-card
entity: light.living_room
off_tap_action:
  action: scene
  scene: scene.evening
on_tap_action:
  action: turn-off
```

When the action is the same for lights on and off, use just `tap_action` / `hold_action`. For example `offClickAction: turn-on` with `onClickAction: turn-off` becomes:
```yaml
tap_action:
  action: toggle
```

Remove the old options from the card when you add the new ones. An old option works as the one that replaces it, so for example a forgotten `onClickAction` wins over `tap_action` when the lights are on.

## `tap_action`, `hold_action` and `double_tap_action` are no longer ignored

**Who is affected:** cards that already contain these options, e.g. left over from another card type.

Version 1.x ignored them, version 2.0 uses them. Remove them if you don't want them. An invalid action shows an error on the card.

## Hold takes longer

**Who is affected:** everyone who uses hold on the card or on the tiles of the Hue Screen.

Tap and hold are now detected by Home Assistant, the same way as on its own cards. Hold needs half a second (a quarter of a second in 1.x). When the card has a `double_tap_action`, the tap action runs after a short delay, because the card waits for a possible second tap.

## `switchOnScene` with switches

**Who is affected:** cards with `switchOnScene` that also contain `switch.*` entities.

The switch of the card now only activates the scene. In 1.x it also turned on all `switch.*` entities of the card, even when they were not part of the scene. If you want them to turn on, add them to the scene.

## Order of scenes

**Who is affected:** cards with `sceneOrder: name-asc` or `name-desc`.

The scenes are now sorted by their names, in 1.x they were sorted by their entity IDs. There is nothing to change in the card. If you want another order, list the scenes in `scenes`.

## Scenes that don't exist

**Who is affected:** cards with a removed, renamed or disabled scene in `scenes`, `switchOnScene` or in a `scene` action.

The card shows an error with the entity ID of the scene instead of its content. Before, the scene was only missing in the Hue Screen and the switch or the action did nothing.

**What to do:** remove the scene from the configuration of the card, or fix its entity ID.

## Brightness and color of light groups

**Who is affected:** cards with a light group (Home Assistant light group, Hue room or zone, ...), also when it comes from `area`, `floor` or `label`.

When only some lights of the group are on, the brightness slider and the color picker now change only these lights. In 1.x they also turned on the rest of the group. When all lights of the group are off, the slider still turns all of them on (with `allowZero`).

To turn on all lights of a partially lit group from the card, call Home Assistant directly, e.g. with a double tap:
```yaml
double_tap_action:
  action: perform-action
  perform_action: light.turn_on
  target:
    entity_id: light.living_room_group
```

## `hueBorders` and `offShadow`

**Who is affected:** cards with `hueBorders` or `offShadow`.

These options are deprecated. They still work in 2.0 (with a warning in the browser console), but they will be removed in a future version. Replace them with [`hueStyle`](../README.md#hue-style):

Before:
```yaml
hueBorders: false
offShadow: false
```

After:
```yaml
hueStyle:
  borders: false
  offShadow: false
```

If you also have `offColor: theme-color` and `hueScreenBgColor: theme-color`, replace all four options with `hueStyle: false`. The card then takes everything from the theme, including the switch and the slider.

When `hueStyle` is set, the old options are ignored.

## White switches and sliders

**Who is affected:** everyone. The `mushroom` slider keeps its look, but the switch next to it is white too.

The switches and brightness sliders are white, like in the Hue App. In 1.x they had the colors of the theme. When the lights are off and the slider can't turn them on (`allowZero` is off), the slider has no handle and shows no value.

To get the theme colors back:
```yaml
hueStyle:
  controls: false
```

## Icons of switches and some lights

**Who is affected:** cards with one entity, and the tiles and color picker markers in the Hue Screen, when the entity has no icon of its own.

Switches, outlets and lights whose integration has a special icon for them (e.g. LED strips) now show the icon from Home Assistant instead of a light bulb. To get the light bulb back everywhere (also in the color picker), set the icon of the entity in Home Assistant. For a single card or tile, use the `icon` option:
```yaml
type: custom:hue-like-light-card
entity: switch.floor_lamp
icon: mdi:lightbulb
```

## Header of the Hue Screen with `offColor: theme-color`

**Who is affected:** cards with `offColor: theme-color`, unless `hueScreenBgColor` is also `theme-color`.

When the lights are off, the header of the Hue Screen now has the background of the Hue Screen (dark by default) instead of the card color of the theme. To take both from the theme, add `hueScreenBgColor: theme-color`.

## Hue Screen with `hueScreenBgColor: theme-color`

**Who is affected:** cards with `hueScreenBgColor: theme-color`.

The Hue Screen now has the dialog background of the theme, like the other Home Assistant dialogs (including transparency and blur). In 1.x it had the card background of the theme. Most themes use the same color for both. For a different one, set `hueScreenBgColor` to a color.

## CSS variables of the card

**Who is affected:** themes and card-mod styles that read or set `--hue-background`, `--hue-text-color`, `--hue-box-shadow`, `--hue-light-background`, `--hue-light-text-color` or `--hue-light-box-shadow`.

The variables of the card are now only for setting your own values ([documentation](../README.md#style-variables)):

- **Setting** them no longer needs `!important`. A value you set is used all the time, also when the lights are off.
- **Reading** them doesn't work anymore, they are empty unless you set them. For the color of the lights use `--hue-light-gradient` or `--hue-light-color` ([documentation](../README.md#light-color-variables)). They are set only while the lights are on.

The variables of the light tiles in the Hue Screen (`--hue-light-background`, `--hue-light-text-color`, `--hue-light-box-shadow`) can't be read or set anymore. For the tiles of the lights that are off, use `--hue-tile-off-color` and `--hue-tile-off-text-color`.

Before:
```css
border-left: 5px solid var(--hue-background);
```

After:
```css
:host ha-card.hue-borders {
  border-left: 5px solid var(--hue-light-color, transparent);
}
```

The Hue borders (`hueStyle` part `borders`) remove the border of the card, so a plain `ha-card` selector isn't strong enough for a border, use the one above. With `hueStyle: { borders: false }` a plain `ha-card` works.

The card no longer sets `--ha-card-box-shadow` and `--ha-default-shadow`, and its `ha-card` no longer has the class `new-borders`. Remove them from your card-mod styles.

## card-mod styles with `ha-card::before`

**Who is affected:** card-mod styles that add their own content with `ha-card::before`.

The card now uses `ha-card::before` for smooth changes of its background, so your content would be invisible. Use `ha-card::after` instead.

Before:
```css
ha-card::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 5px;
  background: red;
}
```

After:
```css
ha-card::after {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 5px;
  background: red;
}
```

## Hue Screen and card-mod themes

**Who is affected:** users of a theme that styles dialogs with card-mod (`card-mod-dialog`).

Hue Screen is now a native Home Assistant dialog, so these styles apply to it too and it can look different than in 1.x. To style (or exclude) only the Hue Screen, use the class `type-hue-dialog` of the dialog.

The browser back button still closes the light detail first and then the Hue Screen. The forward button no longer opens the closed light detail or the closed Hue Screen again.
