# Migration from 1.x to 2.0

What to check in your dashboards and themes when you update the Hue-Like Light Card from version 1.x to 2.0.

<!--
Not decided / not merged yet - add a section when it lands on milestone/2.0:
- minimum Home Assistant version (docs/progress.md, remaining work)
- #261: the brightness slider changes only the lights that are on
-->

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

**Who is affected:** everyone (except the `mushroom` slider).

The switches and brightness sliders are white, like in the Hue App. In 1.x they had the colors of the theme. When the lights are off and the slider can't turn them on (`allowZero` is off), the slider has no handle and shows no value.

To get the theme colors back:
```yaml
hueStyle:
  controls: false
```

## Header of the Hue Screen with `offColor: theme-color`

**Who is affected:** cards with `offColor: theme-color`, unless `hueScreenBgColor` is also `theme-color`.

When the lights are off, the header of the Hue Screen now has the background of the Hue Screen (dark by default) instead of the card color of the theme. To take both from the theme, add `hueScreenBgColor: theme-color`.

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

## Hue Screen and card-mod themes

**Who is affected:** users of a theme that styles dialogs with card-mod (`card-mod-dialog`).

Hue Screen is now a native Home Assistant dialog, so these styles apply to it too and it can look different than in 1.x. To style (or exclude) only the Hue Screen, use the class `type-hue-dialog` of the dialog.
