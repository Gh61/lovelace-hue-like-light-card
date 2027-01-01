[![hacs_badge](https://img.shields.io/badge/HACS-Default-41BDF5.svg)](https://github.com/hacs/integration) [![Tests](https://github.com/Gh61/lovelace-hue-like-light-card/actions/workflows/validation.yml/badge.svg)](https://github.com/Gh61/lovelace-hue-like-light-card/actions/workflows/validation.yml) [![Donate](https://img.shields.io/badge/Donate-PayPal-green.svg)](https://www.paypal.me/paygh61/) ![Downloads](https://img.shields.io/github/downloads/Gh61/lovelace-hue-like-light-card/total.svg)


# Hue-Like Light Card for Home Assistant

This [dashboard](https://www.home-assistant.io/getting-started/concepts-terminology/#dashboards) card is providing light control. It is inspired by original Philips Hue app.

<p>
  <img alt="Screen1" src="https://github.com/Gh61/lovelace-hue-like-light-card/raw/main/doc_img/screen1.png" height="360" />
  <img alt="Hue-Screen2" src="https://github.com/Gh61/lovelace-hue-like-light-card/raw/main/doc_img/hue-screen2.png" height="360" />
  <img alt="Hue-Screen-Detail1" src="https://github.com/Gh61/lovelace-hue-like-light-card/raw/main/doc_img/hue-screen-detail-1.png" height="360" />
</p>

\* *intensity of color, shadow and other UI properties may be subject of change*

### Basic configuration
```yaml
type: custom:hue-like-light-card
entity: light.livingroom_color
```
Where **livingroom_color** is the [entity](https://www.home-assistant.io/getting-started/concepts-terminology/#devices--entities) id of some existing **light**.

You can also add the card from the list of cards in the dashboard editor. The options of a new or existing card can be set in the visual editor, or as YAML *(since version 2.0.0)*.

For more options see [Configuration](#configuration) or let yourself inspire in [Examples of configuration](#examples-of-configuration)

### Hue icons
For the best experience use with [hass-hue-icons](https://github.com/arallsopp/hass-hue-icons).
You can then use icons you are used to (from Philips Hue app).

Also this card will detect these icons installed and will use them prior to HA icons on some places (eg. brightness icon).

## Installation

Requires Home Assistant **2026.5.2** or newer.

### HACS

- Open HACS
- Go to "Frontend" section
- Click button with "+" icon
- Search for "Hue-Like Light Card"
- Install repository in HACS
- Refresh your browser

### Manual

- Download `hue-like-light-card.js` file from the [latest release](https://github.com/Gh61/lovelace-hue-like-light-card/releases/latest)
- Save downloaded file somewhere in `<ha config>/www/` directory, e.g. `/config/www/custom_lovelace/hue-like-light-card.js`
- Add saved file to [Lovelace resources](https://my.home-assistant.io/redirect/lovelace_resources/)
  ```yaml
  url: /local/custom_lovelace/hue-like-light-card.js
  type: module
  ```
- Restart HA if you had to create `www` directory
- Refresh your browser

## Configuration

<b>This table may contain not yet released options.❗❗❗</b><br/>
Some of these options may not be in the latest version. Please always check the **Since** column.

<table>
  <tr>
    <th>Key</th>
    <th>Type</th>
    <th>Required</th>
    <th>Since</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td><code>entity</code></td>
    <td>string</td>
    <td>yes*</td>
    <td>1.0.0</td>
    <td>-</td>
    <td><b>Light</b> or <b>switch</b> <i>(since 1.9.0)</i> entity ID (eg. <code>light.my_light</code>)</td>
  </tr>
  <tr>
    <td><code>entities</code></td>
    <td>list of strings OR list of <a href="#entity-configuration">Entities</a></td>
    <td>yes*</td>
    <td>1.0.0</td>
    <td>-</td>
    <td>Multiple <b>Light</b> and/or <b>switch</b> <i>(since 1.9.0)</i> entity IDs</td>
  </tr>
  <tr>
    <td><code>floor</code></td>
    <td>string</td>
    <td>yes*</td>
    <td>1.8.0</td>
    <td>-</td>
    <td>
      Name or ID of <b>Floor</b> with lights<br/>
      (eg. <code>First floor</code> or <code>first_floor</code>)
    </td>
  </tr>
  <tr>
    <td><code>area</code></td>
    <td>string</td>
    <td>yes*</td>
    <td>1.6.0</td>
    <td>-</td>
    <td>
      Name or ID of <b>Area</b> with lights<br/>
      (eg. <code>Living room</code> or <code>living_room</code>)
    </td>
  </tr>
  <tr>
    <td><code>label</code></td>
    <td>string</td>
    <td>yes*</td>
    <td>1.7.0</td>
    <td>-</td>
    <td>
      Name or ID of <b>Label</b> with lights<br/>
      (eg. <code>Kitchen - desk</code> or <code>kitchen_desk</code>)
    </td>
  </tr>
  <tr>
    <td><code>groupEntity</code></td>
    <td>string</td>
    <td>no</td>
    <td>1.6.0</td>
    <td>-</td>
    <td><b>Light</b> entity ID that represents the group of light entities (eg. <code>light.my_light_group</code>). Some platforms (<i>like hue</i>) will provide an entity representing the room, in addition to the individual light entities (<i>might be disabled by default</i>). This can be defined to toggle the lights all at once, rather than successively.</td>
  </tr>
  <tr>
    <td><code>expandGroups</code></td>
    <td>bool</td>
    <td>no</td>
    <td>2.0.0</td>
    <td><code>false</code></td>
    <td>If set to <code>true</code>, light groups are replaced by their lights. See <a href="#expanding-groups">Expanding groups</a>.</td>
  </tr>
  <tr>
    <td><code>title</code></td>
    <td><a href="#text-template">Text Template</a></td>
    <td>no</td>
    <td>1.0.0</td>
    <td><i>Lights name</i></td>
    <td>Card title</td>
  </tr>
  <tr>
    <td><code>description</code></td>
    <td><a href="#text-template">Text Template</a> OR <code>false</code></td>
    <td>no</td>
    <td>1.5.0</td>
    <td><i><a href="#automatic-description">automatic description</a></i></td>
    <td>Description under the cards title. Placeholder <code>%s</code> can be used for showing number of lit lights. (eg. <code>'Is on: %s'</code>)<br/>If set to <code>false</code>, description will not show.</td>
  </tr>
  <tr>
    <td><code>icon</code></td>
    <td>string</td>
    <td>no</td>
    <td>1.0.0</td>
    <td><i><a href="#automatic-icon">automatic icon</a></i></td>
    <td>Card icon</td>
  </tr>
  <tr>
    <td><code>iconSize</code></td>
    <td><a href="#icon-size">Icon size</a></td>
    <td>no</td>
    <td>1.4.2</td>
    <td><code>original</code></td>
    <td>Card icon size</td>
  </tr>
  <tr>
    <td><code>showSwitch</code></td>
    <td>boolean</td>
    <td>no</td>
    <td>1.2.1</td>
    <td><code>true</code></td>
    <td>When set to <code>false</code>, toggle switch will not be visible on card. This will give more space for <code>title</code>.<br/>
    (You can then use the <code>toggle</code> <a href="#actions">action</a> in <code>tap_action</code> to turn the lights on/off.)</td>
  </tr>
  <tr>
    <td><code>switchOnScene</code></td>
    <td>string</td>
    <td>no</td>
    <td>1.6.0</td>
    <td>-</td>
    <td><b>Scene</b> entity ID (eg. <code>scene.office_bright</code>).<br/>If set, this scene will be activated when switch changes from OFF to ON (instead of just turning all lights on).</td>
  </tr>
  <tr>
    <td><code>infoEntity</code></td>
    <td>string</td>
    <td>no</td>
    <td>2.0.0</td>
    <td>-</td>
    <td>ID of <b>any</b> entity (eg. <code>sensor.living_room_power</code>). Its state is shown next to the switch on the card and in the <a href="#hue-screen">Hue Screen</a>.</td>
  </tr>
  <tr>
    <td><code>slider</code></td>
    <td><a href="#slider-type">Slider type</a></td>
    <td>no</td>
    <td>1.5.0</td>
    <td><code>default</code></td>
    <td>You can choose between diferent sliders or hide the slider.</td>
  </tr>
  <tr>
    <td><code>scenes</code></td>
    <td>list of <a href="#scenes-configuration">Scenes</a><br/>OR empty list <code>[]</code></td>
    <td>no</td>
    <td>1.1.0</td>
    <td><i><a href="#scenes-detection">automatic detection</a></i></td>
    <td>Scenes shown in <a href="#hue-screen">Hue screen</a></td>
  </tr>
  <tr>
    <td><code>sceneOrder</code></td>
    <td><a href="#scene-order">Scene Order</a></td>
    <td>no</td>
    <td>1.5.0</td>
    <td><code>default</code></td>
    <td>Order of <a href="#scenes-detection">automatically detected</a> scenes shown in <a href="#hue-screen">Hue screen</a></td>
  </tr>
  <tr>
    <td><code>sceneProvider</code></td>
    <td>single OR list of <a href="#scene-provider">Scene Providers</a></td>
    <td>no</td>
    <td>1.11.0</td>
    <td><code>'ha-scenes'</code></td>
    <td>The provider(s) of scenes to be displayed</td>
  </tr>
  <tr>
    <td><code>allowZero</code></td>
    <td>boolean</td>
    <td>no</td>
    <td>1.0.0</td>
    <td><code>false</code></td>
    <td>If turned on, the slider can be moved to and from value 0.<br/>(turning off/on the the lights)</td>
  </tr>
  <tr>
    <td><code>liveUpdate</code></td>
    <td>boolean</td>
    <td>no</td>
    <td>1.12.0</td>
    <td><code>true</code></td>
    <td>If turned on, the lights are updated continuously while dragging the slider, color picker marker or brightness bar. If turned off, the lights are updated only when dragging ends. See <a href="#live-updates">Live updates</a>.</td>
  </tr>
  <tr>
    <td><code>defaultColor</code></td>
    <td><a href="#color">Color</a></td>
    <td>no</td>
    <td>1.0.0</td>
    <td><code>'warm'</code></td>
    <td>
      If selected light (or lights) doesn't have RGB mode,<br/>this value is used as color when the light is on.
  </tr>
  <tr>
    <td><code>offColor</code></td>
    <td><a href="#colorextended">ColorExtended</a></td>
    <td>no</td>
    <td>1.0.0</td>
    <td><code>'#666'</code><br/>(<code>'#363636'</code> for <a href="#hue-screen">Hue Screen</a>)</td>
    <td>
      The color of the pane, when all lights are off.
      When set, also used in <a href="#hue-screen">Hue Screen</a> header (recommended setting also <code>hueScreenBgColor</code> accordingly).
    </td>
  </tr>
  <tr>
    <td><code>hueScreenBgColor</code></td>
    <td><a href="#colorextended">ColorExtended</a></td>
    <td>no</td>
    <td>1.1.0</td>
    <td><code>'#171717'</code></td>
    <td>
      Background color of <a href="#hue-screen">Hue Screen</a>
    </td>
  </tr>
  <tr>
    <td><code>theme</code></td>
    <td><i>Installed theme name</i></td>
    <td>no</td>
    <td>1.2.1</td>
    <td><i>Global HA theme</i></td>
    <td>Will use specific theme for this single card. Other than the current selected globally in Home Assistant.<br/>Usable mainly when <a href="#hue-style"><code>hueStyle</code></a> (or <a href="#hue-screen-style"><code>hueScreenStyle</code></a> for the Hue Screen) is at least partly off.</td>
  </tr>
  <tr>
    <td><s><code>disableOffShadow</code></s></td>
    <td>boolean</td>
    <td>no</td>
    <td><i>removed in 1.6.0</i></td>
    <td><code>false</code></td>
    <td><s>If turned on, the card will not have inner shadow, when all lights are off.</s></td>
  </tr>
  <tr>
    <td><code>hueStyle</code></td>
    <td>boolean, list or object</td>
    <td>no</td>
    <td>2.0.0</td>
    <td><code>true</code></td>
    <td>Which parts have the native Hue look, the others are taken from the current theme. See <a href="#hue-style">Hue style</a>.</td>
  </tr>
  <tr>
    <td><code>hueScreenStyle</code></td>
    <td>boolean, list or object</td>
    <td>no</td>
    <td>2.0.0</td>
    <td><i>value of <code>hueStyle</code></i></td>
    <td>Same as <code>hueStyle</code>, but only for the <a href="#hue-screen">Hue Screen</a>. See <a href="#hue-screen-style">Hue Screen style</a>.</td>
  </tr>
  <tr>
    <td><code>offShadow</code></td>
    <td>boolean</td>
    <td>no</td>
    <td>1.3.0<br/><i>deprecated since 2.0.0</i></td>
    <td><code>true</code></td>
    <td>If turned off, the card will not have inner shadow, when all lights are off. Use <a href="#hue-style"><code>hueStyle</code></a> instead.</td>
  </tr>
  <tr>
    <td><code>hueBorders</code></td>
    <td>boolean</td>
    <td>no</td>
    <td>1.0.0<br/><i>deprecated since 2.0.0</i></td>
    <td><code>true</code></td>
    <td>If turned off, the card will take border settings from current Home Assistant theme. Use <a href="#hue-style"><code>hueStyle</code></a> instead.</td>
  </tr>
  <tr>
    <td><code>sceneRows</code></td>
    <td>number (<code>1</code> - <code>3</code>)</td>
    <td>no</td>
    <td>2.0.0</td>
    <td><code>2</code></td>
    <td>Number of rows with scenes in the <a href="#hue-screen">Hue Screen</a>.</td>
  </tr>
  <tr>
    <td><code>lightRows</code></td>
    <td>number (<code>1</code> - <code>3</code>)</td>
    <td>no</td>
    <td>2.0.0</td>
    <td><code>1</code></td>
    <td>Number of rows with lights in the <a href="#hue-screen">Hue Screen</a>.</td>
  </tr>
  <tr>
    <td><code>apiId</code></td>
    <td>string</td>
    <td>no</td>
    <td>1.7.0</td>
    <td>-</td>
    <td>Identifier of the card for the <a href="#api-interface">API interface</a>.</td>
  </tr>
  <tr>
    <td><code>isVisible</code></td>
    <td>boolean</td>
    <td>no</td>
    <td>1.7.0</td>
    <td><code>true</code></td>
    <td>If turned off, the card will be hidden. (Use this if you only want the API functions.)</td>
  </tr>
  <tr>
    <td><s><code>resources</code></s></td>
    <td>Resources object</td>
    <td>no</td>
    <td><i>removed in 1.5.0<i></td>
    <td>-</td>
    <td><s>Can change (localize) texts on this card</s><br/><i>Replaced with integrated localization.</i></td>
  </tr>
  <tr>
    <td><code>style</code></td>
    <td></td>
    <td>no</td>
    <td>1.4.0</td>
    <td>-</td>
    <td>Support for the <a href="https://github.com/thomasloven/lovelace-card-mod">card-mod</a>.</td>
  </tr>
  <tr>
    <td><code>card_mod</code></td>
    <td></td>
    <td>no</td>
    <td>1.4.0</td>
    <td>-</td>
    <td>Support for the <a href="https://github.com/thomasloven/lovelace-card-mod">card-mod</a>.</td>
  </tr>
  <tr>
    <td colspan="6">
      <i>* At least one of these options must be filled in. <b>Only entities of <code>light</code> domain and/or floors, areas and labels with <code>light</code> domain entities are supported.</b></i>
    </td>
  </tr>
</table>

## Entity Configuration
<table>
  <tr>
    <th>Key</th>
    <th>Type</th>
    <th>Required</th>
    <th>Since</th>
    <th>Description</th>
  </tr>
  <tr>
    <td><code>entity</code></td>
    <td>string</td>
    <td>yes</td>
    <td>1.4.1</td>
    <td><b>Light</b> or <b>switch</b> <i>(since 1.9.0)</i> entity ID (eg. <code>light.my_light</code>)</td>
  </tr>
  <tr>
    <td><code>title</code></td>
    <td>string</td>
    <td>no</td>
    <td>1.8.0</td>
    <td>Light title shown on <a href="#hue-screen">Hue Screen</a></td>
  </tr>
  <tr>
    <td><code>icon</code></td>
    <td>string</td>
    <td>no</td>
    <td>1.8.0</td>
    <td>Light icon shown on <a href="#hue-screen">Hue Screen</a></td>
  </tr>
</table>

### Click & Hold configuration
<table>
  <tr>
    <th>Key</th>
    <th>Type</th>
    <th>Required</th>
    <th>Since</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td><code>tap_action</code></td>
    <td><a href="#actions">Action</a></td>
    <td>no</td>
    <td>2.0.0</td>
    <td><code>hue-screen</code></td>
    <td>Action when the card is tapped</td>
  </tr>
  <tr>
    <td><code>hold_action</code></td>
    <td><a href="#actions">Action</a></td>
    <td>no</td>
    <td>2.0.0</td>
    <td><code>more-info</code></td>
    <td>Action when the card is pressed (held)</td>
  </tr>
  <tr>
    <td><code>double_tap_action</code></td>
    <td><a href="#actions">Action</a></td>
    <td>no</td>
    <td>2.0.0</td>
    <td><code>none</code></td>
    <td>Action when the card is double-tapped (a configured double tap delays the tap by 250 ms)</td>
  </tr>
  <tr>
    <td><code>on_tap_action</code>, <code>on_hold_action</code>, <code>on_double_tap_action</code></td>
    <td><a href="#actions">Action</a></td>
    <td>no</td>
    <td>2.0.0</td>
    <td>-</td>
    <td>Overrides the general action when any of <b>lights is on</b></td>
  </tr>
  <tr>
    <td><code>off_tap_action</code>, <code>off_hold_action</code>, <code>off_double_tap_action</code></td>
    <td><a href="#actions">Action</a></td>
    <td>no</td>
    <td>2.0.0</td>
    <td>-</td>
    <td>Overrides the general action when all <b>lights are off</b></td>
  </tr>
  <tr>
    <td><s><code>offClickAction</code></s></td>
    <td><a href="#click-hold-action">Action</a></td>
    <td>no</td>
    <td>1.1.0<br/>(deprecated in 2.0.0)</td>
    <td><code>hue-screen</code></td>
    <td>Action when tile is clicked and all <b>lights are off</b><br/>Deprecated, use <code>off_tap_action</code>.</td>
  </tr>
  <tr>
    <td><s><code>offClickData</code></s></td>
    <td><a href="#action-data">Action Data</a></td>
    <td>no</td>
    <td>1.1.0<br/>(deprecated in 2.0.0)</td>
    <td>-</td>
    <td><a href="#action-data">Data</a> for <code>offClickAction</code><br/>Deprecated, the data are part of the <a href="#actions">action object</a>.</td>
  </tr>
  <tr>
    <td><s><code>onClickAction</code></s></td>
    <td><a href="#click-hold-action">Action</a></td>
    <td>no</td>
    <td>1.1.0<br/>(deprecated in 2.0.0)</td>
    <td><code>hue-screen</code></td>
    <td>Action when tile is clicked and any of <b>lights is on</b><br/>Deprecated, use <code>on_tap_action</code>.</td>
  </tr>
  <tr>
    <td><s><code>onClickData</code></s></td>
    <td><a href="#action-data">Action Data</a></td>
    <td>no</td>
    <td>1.1.0<br/>(deprecated in 2.0.0)</td>
    <td>-</td>
    <td><a href="#action-data">Data</a> for <code>onClickAction</code><br/>Deprecated, the data are part of the <a href="#actions">action object</a>.</td>
  </tr>
  <tr>
    <td><s><code>offHoldAction</code></s></td>
    <td><a href="#click-hold-action">Action</a></td>
    <td>no</td>
    <td>1.6.0<br/>(deprecated in 2.0.0)</td>
    <td><code>more-info</code></td>
    <td>Action when tile is pressed and all <b>lights are off</b><br/>Deprecated, use <code>off_hold_action</code>.</td>
  </tr>
  <tr>
    <td><s><code>offHoldData</code></s></td>
    <td><a href="#action-data">Action Data</a></td>
    <td>no</td>
    <td>1.6.0<br/>(deprecated in 2.0.0)</td>
    <td>-</td>
    <td><a href="#action-data">Data</a> for <code>offHoldAction</code><br/>Deprecated, the data are part of the <a href="#actions">action object</a>.</td>
  </tr>
  <tr>
    <td><s><code>onHoldAction</code></s></td>
    <td><a href="#click-hold-action">Action</a></td>
    <td>no</td>
    <td>1.6.0<br/>(deprecated in 2.0.0)</td>
    <td><code>more-info</code></td>
    <td>Action when tile is pressed and any of <b>lights is on</b><br/>Deprecated, use <code>on_hold_action</code>.</td>
  </tr>
  <tr>
    <td><s><code>onHoldData</code></s></td>
    <td><a href="#action-data">Action Data</a></td>
    <td>no</td>
    <td>1.6.0<br/>(deprecated in 2.0.0)</td>
    <td>-</td>
    <td><a href="#action-data">Data</a> for <code>onHoldAction</code><br/>Deprecated, the data are part of the <a href="#actions">action object</a>.</td>
  </tr>
</table>

### Automatic Icon
- If `label` option is set and given label has icon, the icon is taken from label.
- If the card has **one** light entity attached, the icon is taken from entity.
    - If the entity has no icon:
        - If the entity is switch/outlet: HA icon (*since version 2.0.0*)
        - If the entity is light and not a lightbulb (e.g. a LED strip): HA integration icon (*since version 2.0.0*)
        - Otherwise `mdi:lightbulb` (![lightbulb](https://user-images.githubusercontent.com/10837736/171443813-5e0dc16c-de15-43a1-9e96-0917c038e0a9.svg)) is used.
- If the card has **two** lights `mdi:lightbulb-multiple` (![lightbulb-multiple](https://user-images.githubusercontent.com/10837736/171444016-4b571fcf-0e30-4eca-9baf-61a710c17c05.svg)) is used.
- If the card has **three or more** lights attached, `mdi:lightbulb-group` (![lightbulb-group](https://user-images.githubusercontent.com/10837736/171444069-639d41d5-1dc7-4bd7-8104-b77f52df86fb.svg)) is used.


When [hass-hue-icons](https://github.com/arallsopp/hass-hue-icons) is installed *(Since version 1.4.1)*:
- If the card has **one** light entity attached, the icon is taken from entity.
    - If the entity has no icon and there is no icon from Home Assistant (see above), `hue:bulb-classic` (<img alt='bulb-classic' src='https://raw.githubusercontent.com/arallsopp/hass-hue-icons/main/docs/svgs/bulb-classic.svg' height="24">) is used.
- If the card has **two** lights `hue:bulb-group-classic` (<img alt='bulb-group-classic' src='https://raw.githubusercontent.com/arallsopp/hass-hue-icons/main/docs/custom_svgs/bulb-group-classic.svg' height="24">) is used.
- If the card has **three** lights attached, `hue:bulb-group-classic-3` (<img alt='bulb-group-classic-3' src='https://raw.githubusercontent.com/arallsopp/hass-hue-icons/main/docs/custom_svgs/bulb-group-classic-3.svg' height="24">) is used.
- If the card has **four or more** lights attached, `hue:bulb-group-classic-4` (<img alt='bulb-group-classic-4' src='https://raw.githubusercontent.com/arallsopp/hass-hue-icons/main/docs/custom_svgs/bulb-group-classic-4.svg' height="24">) is used.

### Automatic description
*Since version 1.5.0*

Based on number of lit lights in group, one of the 4 localized text is used (priority from top):
- **0** lights on
- **ALL** lights on
- **1** light on
- **X/Y** lights on

Right after the scene from `switchOnScene` is activated, **Turning on...** is shown for a moment, until the state of the lights is known.

### Icon size
*Since version 1.4.2*

You can set size of the icon on hue card. Possibilities are:
- `big` - default icon size for versions <= 1.4.1 [value: **2.0**]
- `original` - default icon size [value: **1.41666667**]
- `small` - [value: **1.0**]
- any size you want (as number), examples:
    - `0.5` = 12px
    - `1.0` = 24px
    - `1.5` = 36px
    - `2.0` = 48px
    - ... you got it

## Slider Type
*Since version 1.5.0*

You can set slider to on of following options:
- `default` - will use default slider
- `none` - will hide the slider entirely (same state, as if the light does not have brightness control)
- `mushroom` - will use [Mushroom slider](https://github.com/piitaya/lovelace-mushroom).

### Mushroom slider
[Mushroom](https://github.com/piitaya/lovelace-mushroom) must be installed for this option to work.

![Mushroom usage](/doc_img/mushroom-screen1.png)

You can customize properties of mushroom slider using [Card mod](https://github.com/thomasloven/lovelace-card-mod):

![Mushroom customization](/doc_img/mushroom-screen2.png)
```yaml
type: custom:hue-like-light-card
entity: light.office
slider: mushroom
theme: synthwave
card_mod:
  style: |
    .brightness-slider {
      --mush-control-height: 42px;
      --slider-color: white;
    }
```

## Hue style
*Since version 2.0.0*

By default the card and the [Hue Screen](#hue-screen) are styled to look like the official Hue App.
You can change this by using the `hueStyle` and/or `hueScreenStyle` options. These options can turn the Hue styling off, completely or only some parts of it.
The parts that are off are taken from the current Home Assistant theme.

| Part | On (Hue Style) | Off (theme) |
|---|---|---|
| `borders` | rounded corners and shadow around the card, rounded corners of the Hue Screen | borders of the theme |
| `colors` | gray card when the lights are off, dark Hue Screen | theme colors; default of `offColor` and `hueScreenBgColor` is `theme-color` |
| `controls` | white switches and sliders (not the `mushroom` slider) | switches and sliders in theme colors |
| `offShadow` | inner shadow of the card and the Hue Screen header when all lights are off | no inner shadow |

Everything from the theme:
```yaml
type: custom:hue-like-light-card
entity: light.office
hueStyle: false
```

With a list, only the listed parts are on:
```yaml
hueStyle:
  - borders
  - controls
```

With an object, everything is on except the parts you turn off:
```yaml
hueStyle:
  controls: false
```

When `offColor` or `hueScreenBgColor` is set, it is used regardless of `hueStyle` and `hueScreenStyle`.

### Hue Screen style
By default the Hue Screen is styled the same way as the card - setting the `hueStyle` option also changes the look of the Hue Screen.
If you want a different style for the Hue Screen, use the `hueScreenStyle` option.
The setup works the same way (`true`/`false`/list/object).
When `hueScreenStyle` is set, it's completely independent - the Hue Screen no longer reads the `hueStyle` option.

The card in theme colors, the Hue Screen like in the Hue App:
```yaml
hueStyle: false
hueScreenStyle: true
```

Hue-styled card, the Hue Screen in theme colors:
```yaml
hueScreenStyle:
  colors: false
```

## Style variables
*Since version 2.0.0*

The colors the card chooses can be changed by these CSS variables, in a theme or with [Card mod](https://github.com/thomasloven/lovelace-card-mod):

| Variable | What it changes |
|---|---|
| `--hue-background` | background of the card and the [Hue Screen](#hue-screen) header |
| `--hue-text-color` | text and icon on this background |
| `--hue-box-shadow` | shadow of the card and the Hue Screen header |
| `--hue-switch-color` | switch that is on |
| `--hue-slider-color` | brightness slider (not the `mushroom` one) |
| `--hue-tile-off-color`<br/>`--hue-tile-off-text-color` | tiles of scenes and of the lights that are off in the Hue Screen, controls in the light detail |

Variables set in a theme change the card and the Hue Screen, card-mod on the card changes only that card. E.g. a green slider and switch:
```yaml
type: custom:hue-like-light-card
entity: light.office
card_mod:
  style: |
    :host {
      --hue-slider-color: green;
      --hue-switch-color: green;
    }
```

The variables are only for setting your own values. To use the color of the lights in your styles, see [Light color variables](#light-color-variables).

## Light color variables
*Since version 2.0.0*

While the lights are on, the card sets these CSS variables, which can be used with [Card mod](https://github.com/thomasloven/lovelace-card-mod):

| Variable | Value |
|---|---|
| `--hue-light-color` | one color, the average color of all lights that are on |
| `--hue-light-gradient` | the same background as the lit card has: a gradient of the colors of all lights that are on.<br/>For use in CSS `background` property, doesn't work in `background-color` |

E.g. the icon in the color of the lights, on a dark circle:
```yaml
type: custom:hue-like-light-card
entity: light.office
card_mod:
  style: |
    ha-card ha-icon {
      padding: 6px 0;
      color: var(--hue-light-color, white);
      background: radial-gradient(circle closest-side, rgba(0, 0, 0, 0.8) 95%, transparent);
    }
```

Or the title written in the colors of the lights, on the card background of the theme:
```yaml
type: custom:hue-like-light-card
area: living_room
card_mod:
  style: |
    ha-card.state-on {
      background: var(--ha-card-background, var(--card-background-color));
      --hue-text-color: var(--primary-text-color);
    }
    ha-card.state-on h2 {
      background: var(--hue-light-gradient);
      background-clip: text;
      color: transparent;
    }
```

## Light groups handling

When only some lights are on, the brightness slider changes only these lights, like in the Hue App. When all lights are off, it turns all of them on (only with `allowZero`, the slider is disabled otherwise).

When working with light groups (Home Assistant light group, Hue room or zone, ...) exposed as single `light.group_entity`, native HA behavior is to set new brightness to all lights in the group (even the lights that are off). There is a [proposal](https://github.com/home-assistant/architecture/discussions/537) to add a new service for changing only the lit lights. Until then, you can also use the [Relative Light Group](https://github.com/Cheerpipe/ha-relative-light-group) integration.

*Since version 2.0.0*

This card is trying to mitigate this issue by expanding the group and setting the brightness (or color) only to lit lights - like the Hue App does.

*In order for this to work, the group must have the list of its lights in the `entity_id` or `group_entities` attribute. Also when using HA group with `All entities` option, this won't work (because the group is off until all its lights are on).*

### Expanding groups
*Since version 2.0.0*

By default, a light group is shown as one light. Set `expandGroups` to `true` to control and show its lights separately in the [Hue screen](#hue-screen). Groups inside the group are expanded too.

```yaml
type: custom:hue-like-light-card
title: Living room
entity: light.living_room_group
groupEntity: light.living_room_group
expandGroups: true
```

- Groups found in `floor`, `area` and `label` are expanded too.
- The card keeps the title, icon and scenes of the group.
- Set `groupEntity` to the same group to turn all the lights on and off at once.
- To change the title or icon of a single light, add it to `entities`.

## Live updates
*Since version 1.12.0*

While you are dragging the slider (on the card and in the [Hue screen](#hue-screen)), a marker in the color picker or the brightness bar of a light, the lights are updated continuously.

The speed adapts to your installation: the next value is sent only after Home Assistant confirmed the previous one (but at most 5 times per second).
A Hue room or zone (and a card that controls one together with other lights) is updated at most once per second - the Hue bridge can't process faster commands for groups and the lights would lag behind. The lights change smoothly between these updates.

> **Note:** Lights with a weaker connection to their bridge (e.g. farther away from the Hue bridge) respond more slowly, so live updates can be less smooth for them.

While sliding, the brightness is never set to 0 (even with `allowZero`) - the lights are turned off only when you release the slider at 0.

To update the lights only when dragging ends, turn live updates off:

```yaml
type: custom:hue-like-light-card
entity: light.office
liveUpdate: false
```

## Text template
*Since version 1.2.0*<br/>
*Localized since 1.4.0*

The text supports showing entity states and attributes using double curly `{{` brackets `}}`.
When you insert entity name inside these brackets, entity status will be resolved and shown on given place. You can also show attribute on this entity.

#### Simple state
```yaml
type: custom:hue-like-light-card
title: TV - {{ light.tv_backlight }}
entity: light.tv_backlight
```

![Template usage](/doc_img/template-screen1.png)

#### Attribute ussage
```yaml
type: custom:hue-like-light-card
title: Kitchen - desk ({{ light.kitchen_desk1.brightness }}, {{light.kitchen_desk2.brightness}})
icon: mdi:wall-sconce-flat
offColor: '#363636'
entities:
  - light.kitchen_desk1
  - light.kitchen_desk2
```
![Template attribute usage](/doc_img/template-screen2.png)

*When attribute is not available (or is empty) on entity, state of the entity will be shown instead.*

#### Usage in description:
*Since version 1.5.0*

```yaml
type: custom:hue-like-light-card
title: Kitchen - desk 
description: 'Lights on: %s ({{ light.kitchen_desk1.brightness }}, {{light.kitchen_desk2.brightness}})'
icon: mdi:wall-sconce-flat
offColor: '#363636'
entities:
  - light.kitchen_desk1
  - light.kitchen_desk2
```
![Template usage in description](/doc_img/template-screen3.png)

## Color
The color can be defined in following ways:
<ul>
  <li>HEX: <code>'#fff'</code>, <code>'#ffffff'</code></li>
  <li>HEX (with alpha): <code>'#fffa'</code>, <code>'#ffffffaa'</code> <i>(since version 1.4.0)</i></li>
  <li>RGB: <code>'rgb(255,255,255)'</code></li>
  <li>RGBA: <code>'rgba(255,255,255,0.9)'</code> <i>(since version 1.4.0)</i></li>
  <li>WEB name: <code>'red'</code>,<code>'salmon'</code>,<code>'DarkSeaGreen'</code>, etc.</li>
  <li>predefined: <code>'warm'</code> or <code>'cold'</code> (in places where it does make sense)</td></li>
</ul>

## ColorExtended
*Since version 1.2.0*

Same as [Color](#color) and can also be defined as
<ul>
  <li><code>theme-color</code></li>
</ul>
This will pick the color from currently used Home Assistant theme.

## Actions
*Since version 2.0.0*

The card uses the [standard Home Assistant actions](https://www.home-assistant.io/dashboards/actions/) (`tap_action`, `hold_action`, `double_tap_action`) extended by its own actions. Every option is an object with the `action` key and the data of the action.
```yaml
type: custom:hue-like-light-card
...
tap_action:
  action: toggle
hold_action:
  action: hue-screen
double_tap_action:
  action: navigate
  navigation_path: /lovelace/lights
```
*Toggle the lights on tap, open the Hue Screen on hold, navigate on double tap.*

The action can depend on the state of the lights: `on_tap_action` / `off_tap_action` (and the same for `hold` and `double_tap`) override the general action when any light is on / all lights are off.
```yaml
type: custom:hue-like-light-card
...
off_tap_action:
  action: scene
  scene: scene.evening
on_tap_action:
  action: turn-off
```

### Possible actions
<table>
  <tr>
    <th>Action*</th>
    <th>Data</th>
    <th>What is happening</th>
  </tr>
  <tr>
    <td><code>hue-screen</code></td>
    <td>-</td>
    <td>show <a href="#hue-screen">Hue Screen</a> (default for tap)</td>
  </tr>
  <tr>
    <td><code>more-info</code></td>
    <td><code>entity</code> (optional)</td>
    <td>
      Shows the more-info dialog (default for hold).<br/>
      Uses group entity, if set.<br/>
      Uses first lit light if any.<br/>
      Uses first light as backup.
    </td>
  </tr>
  <tr>
    <td><code>toggle</code></td>
    <td>-</td>
    <td>turn off all lights when any is on, otherwise turn on all lights</td>
  </tr>
  <tr>
    <td><code>turn-on</code></td>
    <td>-</td>
    <td>turn on all lights</td>
  </tr>
  <tr>
    <td><code>turn-off</code></td>
    <td>-</td>
    <td>turn off all lights</td>
  </tr>
  <tr>
    <td><code>scene</code></td>
    <td><code>scene</code> (required)</td>
    <td>activate the scene</td>
  </tr>
  <tr>
    <td><code>none</code></td>
    <td>-</td>
    <td>nothing (default for double tap)</td>
  </tr>
  <tr>
    <td><code>navigate</code>, <code>url</code>,<br/><code>perform-action</code> (or the legacy <code>call-service</code>),<br/><code>assist</code>, <code>fire-dom-event</code></td>
    <td>as in Home Assistant</td>
    <td>See <a href="https://www.home-assistant.io/dashboards/actions/">Home Assistant actions</a>.</td>
  </tr>
  <tr>
    <td colspan="3"><i>*The `confirmation` option is only supported for native Home Assistant actions.</i></td>
  </tr>
</table>

## Click (hold) action
*Deprecated in 2.0.0 - use [actions](#actions). The options below keep working for now, each of them as the option that replaces it (e.g. `onClickAction` as `on_tap_action`, so it wins over the general `tap_action`). When both are set, the new one is used. How to replace them: [migration from 1.x to 2.0](docs/migration-2.0.md#click-and-hold-actions).*

<details>
<summary>Deprecated options (click to expand)</summary>

> [!WARNING]
> These options are deprecated and will be removed in a future version.
>
> When the card is clicked or pressed, something can happen. This can be configured through configuration.
> ```yaml
> type: custom:hue-like-light-card
> ...
> offClickAction: turn-on
> onClickAction: turn-off
> offHoldAction: hue-screen
> onHoldAction: hue-screen
> ```
> *Simple example to toggle lights on click.*
>
> ### Possible actions (deprecated options)
> <table>
>   <tr>
>     <th width="120">Key</th>
>     <th><a href="#action-data">Possible data*</a></th>
>     <th>Data required</th>
>     <th>Since</th>
>     <th>What is happening</th>
>   </tr>
>   <tr>
>     <td><code>default</code></td>
>     <td>yes</td>
>     <td>no</td>
>     <td>1.1.0</td>
>     <td>
>       <b>Click</b>: <code>hue-screen</code><br/>
>       <b>Hold</b>: <code>more-info</code>
>     </td>
>   </tr>
>   <tr>
>     <td><code>none</code></td>
>     <td>no</td>
>     <td>no</td>
>     <td>1.1.0</td>
>     <td>nothing</td>
>   </tr>
>   <tr>
>     <td><code>turn-on</code></td>
>     <td>no</td>
>     <td>no</td>
>     <td>1.1.0</td>
>     <td>turn on all lights</td>
>   </tr>
>   <tr>
>     <td><code>turn-off</code></td>
>     <td>no</td>
>     <td>no</td>
>     <td>1.1.0</td>
>     <td>turn off all lights</td>
>   </tr>
>   <tr>
>     <td><code>more-info</code></td>
>     <td>yes (<code>entity</code>)</td>
>     <td>no</td>
>     <td>1.1.0<br/>(group entity 1.8.0)</td>
>     <td>
>       Shows system more-info dialog of one light.<br/>
>       Uses group entity, if set.<br/>
>       Uses first lit light if any.<br/>
>       Uses first light as backup.<br/>
>       When action data are used, any entity can be used.
>     </td>
>   </tr>
>   <tr>
>     <td><code>scene</code></td>
>     <td>yes (<code>scene</code>)</td>
>     <td>yes</td>
>     <td>1.1.0</td>
>     <td>activate selected scene</td>
>   </tr>
>   <tr>
>     <td><code>hue-screen</code></td>
>     <td>no<br/>(is using general <a href="#scenes-configuration"><code>scenes</code></a> config)</td>
>     <td>no</td>
>     <td>1.1.0</td>
>     <td>show <a href="#hue-screen">Hue Screen</a></td>
>   </tr>
> </table>
>
> ### Action data
> Some actions can be configured using action data. Action data parameter can have name (as defined in table above) but it is not mandatory. Both styles are possible.
>
> *Action data without name:*
> ```yaml
> type: custom:hue-like-light-card
> ...
> onClickAction: more-info
> onClickData: media_player.television
> ```
>
> *Action data with name:*
> ```yaml
> type: custom:hue-like-light-card
> ...
> offClickAction: scene
> offClickData:
>   scene: scene.tv_citron
> ```

</details>

## API interface
*Since version 1.7.0*

You can enable the API functions of certain card by passing the `apiId` identifier in the settings. The identifier can be any string you want (although there could be issues with special characters). Give each card its own identifier - when more cards on the page have the same one, the API uses only the first one.
```yaml
type: custom:hue-like-light-card
...
apiId: room1
```
*If you only want to use the API (dialog) from another cards, you can hide this card using `isVisible: false` setting.*

### Javascript usage
When any card on the dashboard has `apiId` filled in, global object named `hue_card` will be available on `window` object.<br/>
![Api-object](/doc_img/api-object.png)
<br/>
There will be API functions for every card, that has `apiId` defined. Functions are named `{apiId}_functionName`.
#### Available functions
<table>
  <tr>
    <th>Name</th>
    <th>Since</th>
    <th>Description</th>
  </tr>
  <tr>
    <td><code>{apiId}_openHueScreen</code></td>
    <td>1.7.0</td>
    <td>Will open <a href="#hue-screen">Hue Screen</a> of the identified card</td>
  </tr>
</table>

### URL usage
The API functions can be called by setting the hash part of the current URL. The URL must be in this format:

```
{anything}#hue_card:{apiId}_{functionName}
```
For example:
```
https://10.0.0.1:8123/lovelace/lights#hue_card:room1_openHueScreen
```
When the URL is correctly set, the API will make the call (in this example to `hue_card.room1_openHueScreen()` which will open the hue screen).
The URL will be then set back to non-hash version (eg. `https://10.0.0.1:8123/lovelace/lights`).

*This is achieved by monitoring the hash part of the current URL and checking for `#hue_card:` prefix.*

This way you can create link, leading to certain lovelace dashboard page and instantly opening Hue Screen for one of your hue-cards.
You can also create navigate action from other card. The click will then result in opening the Hue Screen:

```yaml
type: custom:mushroom-light-card
entity: light.living_room
tap_action:
  action: navigate
  navigation_path: '#hue_card:room1_openHueScreen'
```

## Scenes configuration
To enable switching between scenes, you can configure scenes, that can be activated in [Hue Screen](#hue-screen).<br/>
When no scenes are defined, scenes will be detected [automatically](#scenes-detection).<br/>
If you want to hide scenes completely, you can set the option to empty list <code>scenes: []</code>
### Scene parameters
<table>
  <tr>
    <th>Key</th>
    <th>Type</th>
    <th>Required</th>
    <th>Since</th>
    <th>Default</th>
    <th>Description</th>
  </tr>
  <tr>
    <td><code>entity</code></td>
    <td>string</td>
    <td>yes</td>
    <td>1.1.0</td>
    <td>-</td>
    <td><b>Scene</b> entity ID (eg. <code>scene.tv_orange</code>)</td>
  </tr>
  <tr>
    <td><code>title</code></td>
    <td>string</td>
    <td>no</td>
    <td>1.1.0</td>
    <td><i>Scene name*</i></td>
    <td>Text on scene-button</td>
  </tr>
  <tr>
    <td><code>icon</code></td>
    <td>string</td>
    <td>no</td>
    <td>1.1.0</td>
    <td><i>Icon of scene</i> or <code>'mdi:palette'</code></td>
    <td>Icon on scene-button, empty text for no icon</td>
  </tr>
  <tr>
    <td><code>color</code></td>
    <td><a href="#color">Color</a></td>
    <td>no</td>
    <td>1.1.0</td>
    <td><code>'darkgoldenrod'</code></td>
    <td>Accent color current scene (shown on scene-button)</td>
  </tr>
  <tr>
    <td><code>activation</code></td>
    <td><a href="https://www.home-assistant.io/docs/scripts/service-calls/">Service name</a></td>
    <td>no</td>
    <td>1.2.0</td>
    <td><code>'scene.turn_on'</code></td>
    <td>Service called when scene is activated</td>
  </tr>
  <tr>
    <td><code>activationData</code></td>
    <td>object</td>
    <td>no</td>
    <td>1.2.0</td>
    <td>-</td>
    <td>Data for <code>activation</code> service.** <a href="#custom-scene-activation">Example</a></td>
  </tr>
  <tr>
    <td colspan="6">
      <i>* If the scene name begins with the same text as the card title is, this text is removed.</i>
    </td>
  </tr>
  <tr>
    <td colspan="6">
      <i>** Data always have <code>entity_id</code> parameter filled with <code>entity</code> identifier. You can change this by passing another value as the <code>entity_id</code> parameter.</i>
    </td>
  </tr>
</table>

#### Example of scenes configuration
```yaml
type: custom:hue-like-light-card
...
scenes:
  - scene.colors_bluered            # if only entity is used, it can be written directly
  - entity: scene.colors_cyan
    title: My really favorite scene
    color: cyan
  - entity: scene.colors_blue_xmass
    icon: mdi:tree-outline
  - entity: scene.colors_white
    color: white
    icon: ''                        # when you don't want the icon, you can set it to empty string
```
For the best experience, please fill in both `icon` and `color` for all scenes.

*Since version 1.6.0*

Hue screen will load `entity_picture` from entity itself.<br/>
You can set custom image as `entity_picture` using the `customize_glob` option in [HA configuration](https://www.home-assistant.io/docs/configuration/customizing-devices/#manual-customization).<br/>
As an inspiration look at [this project](https://github.com/mattmon/hue-scene-icons) containing OG hue icons and default config for english scene names.

### Scenes detection
Automatic scene detection will take place when no scenes are configured.

Scenes are detected from areas where lights are placed.<br/>
All scenes from all areas, where configured lights are placed, are taken (duplicates are removed).

**Example:**

`entities:`<br/>
`- light.kitchen_main` => `'Kitchen'` (area) => [`'scene.kitchen_lit'`, `'scene.sink_lit'`]<br/>
`- light.kitchen_corner` => `'Kitchen'` (area) => [`'scene.kitchen_lit'`, `'scene.sink_lit'`]<br/>
`- light.room1` => `'Living room'` (area) => [`'scene.daylight'`, `'scene.nighttime'`, `'scene.reduced'`]<br/>
Scenes Detected: [`'scene.kitchen_lit'`, `'scene.sink_lit'`, `'scene.daylight'`, `'scene.nighttime'`, `'scene.reduced'`]

**Icon** of detected scenes is taken from your Home Assistant settings. You can change the icon in entity settings.

**Color** of scene cannot be detected automatically, for the best experience fill scenes and respective colors manually.

#### Scene Order
*Since version 1.5.0*

Automatically detected scenes can be ordered with `sceneOrder` option. Possible values are:
- `default` 
  - order of scenes depends on order of (first area) light entities.
  - scenes inside areas are in the order provided by Home Assistant.
- `name-asc`
  - all scenes (across all areas) are ordered alphabetically by name **a -> z**
- `name-desc`
  - all scenes (across all areas) are ordered alphabetically by name **z -> a**

This order is **not applied**, when scenes are configured **manually**.

Scenes fill the rows by columns. By default, there are two rows (see option `sceneRows`), populated like this:
```
| 1 | 3 | 5 |
---------------------
| 2 | 4 | ...
```

#### Scene provider
*Since version 1.11.0*

You can choose whether you want to use the default HA scene provider and/or [Hypfer's Scene Presets](https://github.com/Hypfer/hass-scene_presets).

This can be done by changing the config value `sceneProvider` to `scene-presets`. Supported values are `'ha-scenes'` and `'scene-presets'`.
You can set this value to one of them or a list of them. For example:
```yaml
type: custom:hue-like-light-card
...
sceneProvider: scene-presets
```

or

```yaml
type: custom:hue-like-light-card
...
sceneProvider:
  - ha-scenes
  - scene-presets
```

*The order of scenes in [Hue Screen](#hue-screen) depends on the order of providers passed.*

### Custom scene activation
A scene can be activated by any Home Assistant action, set it in `activation` and its parameters in `activationData`.\*\*
The available parameters are described in the documentation of the action, how they are written in YAML is in the [Home Assistant documentation](https://www.home-assistant.io/docs/automation/action/#action-options).

*\*\* The `entity_id` parameter is always filled with the `entity` of the scene, unless you set another value for it in `activationData`.*

**Example:** dynamic scene of the Hue integration
```yaml
type: custom:hue-like-light-card
...
scenes:
  ...
  - entity: scene.colors_tokio
    color: rgb(168, 25, 255)
    icon: mdi:home-city
    title: Tokio (dynamic)
    activation: hue.activate_scene
    activationData:
      dynamic: true
      brightness: 180
      speed: 40
```

## Hue Screen
Hue screen will allow you to activate [scenes](#scenes-configuration), set light colors, temp and brightness (same functionality as official Hue App).
*Function of effects activation will come in the future.*

By default the Hue Screen has the dark look of the official Hue App. To make it look like the other dialogs of your Home Assistant theme, use [`hueStyle: false`](#hue-style), or [`hueScreenStyle: false`](#hue-screen-style) for the Hue Screen only.

![Hue-Screen](/doc_img/hue-screen1.png)
<img alt="Hue-Screen2" src="https://github.com/Gh61/lovelace-hue-like-light-card/raw/main/doc_img/hue-screen2.png" height="540" />
![Hue-Screen-Detail](/doc_img/hue-screen-detail-2.png)
<img alt="Hue-Screen-Detail1" src="https://github.com/Gh61/lovelace-hue-like-light-card/raw/main/doc_img/hue-screen-detail-1.png" height="540" />

## Examples of configuration
#### Area
![Screen10](/doc_img/screen10.png)
```yaml
type: custom:hue-like-light-card
area: Living room
icon: mdi:sofa
offColor: '#363636'
```

#### Multiple lights
![Screen2](/doc_img/screen2.png)
```yaml
type: custom:hue-like-light-card
title: TV colors
entities:
  - light.tvlight_color1
  - light.tvlight_color2
  - light.tvlight_color3
  - light.tvlight_color4
```

#### Custom title and icon
![Screen3](/doc_img/screen3.png)
```yaml
type: custom:hue-like-light-card
entity: light.livingroom_lamp
title: Reading light
icon: mdi:floor-lamp
```

#### No toggle switch
![Screen7](/doc_img/screen7.png)
```yaml
type: custom:hue-like-light-card
title: '[ TV - {{ light.tv_backlight }} ] No switch = more space for title'
entity: light.tv_backlight
icon: mdi:television
showSwitch: false
tap_action:
  action: toggle
offColor: rgb(28,28,28)
```

#### Home Assistant-like
![Screen4](/doc_img/screen4.png)
```yaml
type: custom:hue-like-light-card
title: TV colors
entities:
  - light.tvlight_color1
  - light.tvlight_color2
  - light.tvlight_color3
  - light.tvlight_color4
hueStyle: false
```

#### Turnable with slider
![Screen5](/doc_img/screen5.png)
```yaml
type: custom:hue-like-light-card
title: Living room
entity: light.livingroom_light
allowZero: true
```

#### Custom theme
![Screen8](/doc_img/screen8.png)
```yaml
type: custom:hue-like-light-card
title: Living room
icon: mdi:sofa
hueStyle: false
allowZero: true
entities:
  - light.livingroom_light
  - light.livingroom_color
theme: synthwave
```

#### Non-RGB Light
![Screen6](/doc_img/screen6.png)
```yaml
type: custom:hue-like-light-card
title: Bathroom
iconSize: big
entity: light.bathroom
defaultColor: 'rgb(230,230,255)'
```

#### No description
![Screen9](/doc_img/screen9.png)
```yaml
type: custom:hue-like-light-card
entity: light.office
description: false
```
