# Extras - after the main 2.0 work

Designed features that are not part of the main 2.0 work. The features for 2.1 are done after the 2.0 release, the others at the very end of the [2.0 milestone](progress.md) if there is time, otherwise after the release too. Remove an item once it is done (and record it as any other change, see [coding guidelines §1](coding-guidelines.md#1-principles)).

## Active and dynamic scenes in the Hue screen

Issue [#221](https://github.com/Gh61/lovelace-hue-like-light-card/issues/221), related PR [#515](https://github.com/Gh61/lovelace-hue-like-light-card/pull/515) (Scene Presets only).

Goal: scene tiles behave like in the official Hue app - the tile shows that its scene is active, and another tap starts it as a dynamic scene. Primarily for native Hue scenes, then for Scene Presets.

### Behavior of the scene tile

| State of the scene | Tile | Tap |
|---|---|---|
| inactive | picture / icon | activates the scene |
| active, can be dynamic | play triangle instead of the picture | starts it as a dynamic scene |
| running as a dynamic scene | stop square instead of the picture | stops the dynamics, the scene stays active |
| active, can't be dynamic | highlighted | activates it again |

- Hold stays more-info.
- No new configuration options (speed, interval, transition) - the defaults of the integration are used.
- Scenes with their own `activation` in YAML keep the current behavior.
- When the state of the scene is not known (see the sources below), the tile behaves as today.

### Hue scenes

Everything comes from Home Assistant, nothing is stored in the browser:

| What | Source |
|---|---|
| active scene of a room / zone | `select` entity of the Hue integration (since HA 2026.10): same `device_id` as the scene entity, `platform: hue`, `translation_key: active_scene` in `hass.entities`. Its state is the name of the scene = attribute `name` of the scene entity |
| the scene can be dynamic | scene attribute `is_dynamic: true` (it has more colors, it does **not** mean that it is running) |
| the scene is running as dynamic | light attribute `dynamics: dynamic_palette` (otherwise `none`) |
| activate / stop the dynamics | `scene.turn_on` |
| start as dynamic | `hue.activate_scene` with `dynamic: true` (speed is taken from the scene) |

Measured on HA 2026.12.2 (room with two lights):

- the `select` keeps the scene while it is running as dynamic,
- `scene.turn_on` on a running dynamic scene stops the dynamics, the scene stays active,
- changing the brightness of a light keeps the scene active (and the dynamics running),
- changing the color of a light or turning one light off clears the `select` (`unknown`),
- the changes arrive 1-2 s after the call.

Things to solve:

- Optimistic state - the tile shows the new state right after the tap and returns to the real one when Home Assistant does not confirm it.
- A card with more rooms has more `select` entities, so more scenes can be active at once; the `dynamics` of the lights must be matched to the room of the scene.
- More scenes of the same name in one room: the integration adds a number to the option of the `select` (`Name (2)`), so it does not equal the `name` attribute.
- Smart scenes have their own attribute `is_active`.

### Scene Presets

- Running dynamic presets: websocket command `scene_presets/get_dynamic_scenes` (no events, it has to be polled while the Hue screen is open).
- Start: `scene_presets.start_dynamic_scene`; stop: `scene_presets.stop_dynamic_scenes_for_targets` (also before applying a static preset, otherwise the next step of the dynamic scene overwrites it).
- An active static preset is not known to Home Assistant - the card would have to remember it itself.
- Reusable from PR #515: the websocket call, matching the running presets to the lights of the card, starting and stopping.

### Other Home Assistant scenes

The state of a scene entity is the time of its last activation through Home Assistant. The active scene can only be guessed: the last activated one, until its lights change. Optional, as the last step.

### Implementation notes

- The states and the tap belong to the shared base `HueDialogSceneTile`; Hue scenes and Scene Presets only provide the state and the way to activate, start and stop.
- Comparing the lights with stored colors of the scenes is not a way to go: lights report rounded values, similar scenes can't be told apart and a dynamic scene keeps changing the colors.

## Version 2.1

### Visual card editor

Goal: `HueLikeLightCard.getConfigElement()` returns an editor element (`hue-like-light-card-editor` + `Consts.ElementPostfix`) that renders HA's `<ha-form>` with a schema; `getStubConfig()` already provides the default config (`CardPicker`). Start with the entity selection (`entities`, `entity`, `area`, `floor`, `label`) and the title/icon, grow the schema later.

What is prepared in `src/ha/` (`components/ha-form/types.ts`, `data/selector.ts`, `panels/lovelace/types.ts`, `panels/lovelace/editor/structs/{base-card-struct,action-struct}.ts`, `common/structs/{handle-errors,is-icon}.ts`): `HaFormSchema` / selector types for the schema (`{ name: "entities", selector: { entity: { domain: ["light", "switch"], multiple: true } } }`), the `LovelaceCardEditor` / `LovelaceCardConstructor` interfaces, `baseLovelaceCardConfig` + `superstruct` for validating the incoming config (`assert(config, struct)`), `handleStructError` for user-friendly validation messages, `fireEvent` for the `config-changed` event.

Still needed in our code:
- `interface ConfigChangedEvent { config; error?; guiModeAvailable? }` + `HASSDomEvents["config-changed"]` declaration (HA defines it in `hui-element-editor.ts`, a full component - not copied).
- `<ha-form>` (and the selectors it renders, e.g. `ha-selector-entity`) are HA runtime elements loaded lazily by the dashboard editor. Other cards force-load them before rendering: `const helpers = await window.loadCardHelpers(); helpers.createCardElement({ type: "entities", entities: [] }).constructor.getConfigElement();` - isolate this HA-internals hack with the HA version comment (guidelines §6).
- The card's config parsing (`HueLikeLightCardConfig`) must stay the single source of truth; the editor only edits the raw YAML object (`HueLikeLightCardConfigInterface`) and the preview re-parses it. Mind the camelCase option names - HA's `computeLabel` needs our own labels (localization keys `editor.*`).
- Tests: schema, struct validation; browser test of the editor dialog on the testing dashboard.
