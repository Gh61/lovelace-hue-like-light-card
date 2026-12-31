import { HassEntity, HassEntityAttributeBase } from 'home-assistant-js-websocket';
import { LitElement } from 'lit';
import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { HomeAssistant } from '../ha/types';
import { Func2 } from './functions';
import { IApiWrapper } from './types-api';

export interface HassCustomCardSuggestion {
    config: LovelaceCardConfig;
}

export class HassCustomCardInfo {
    public type: string;
    public name: string;
    public description: string;

    /** Whether the dialog for adding a card shows the card itself (with its stub config) instead of the description. */
    public preview?: boolean;

    /** Offers the card for the entity picked in the dialog for adding a card, since HA 2026.6 (ignored by older versions). */
    public getEntitySuggestion?: Func2<HomeAssistant, string, HassCustomCardSuggestion | null>;
}

interface HassWindowEventMap extends WindowEventMap {
    'pushstate': Event,
    'beforereplacestate': Event,
    'replacestate': Event
}

declare global {
  interface HASSDomEvents {
    // known events here:
    'hass-more-info': Record<string, unknown>;
  }
}

export interface IHassWindow extends Window {
    customCards?: HassCustomCardInfo[];
    customIcons?: Record<string, object>;
    hue_card?: IApiWrapper;
    hue_card_test?: IApiWrapper;

    // custom window events
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    addEventListener<K extends keyof HassWindowEventMap>(type: K, listener: (this: Window, ev: HassWindowEventMap[K]) => any, options?: boolean | AddEventListenerOptions): void;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    removeEventListener<K extends keyof HassWindowEventMap>(type: K, listener: (this: Window, ev: HassWindowEventMap[K]) => any, options?: boolean | EventListenerOptions): void;
}

export interface HassLightAttributes extends HassEntityAttributeBase {
    supported_color_modes?: HassLightColorMode[];

    /** Actual color mode */
    color_mode?: HassLightColorMode;

    /** Minimal color temperature in Kelvins */
    min_color_temp_kelvin?: number;
    /** Maximal color temperature in Kelvins */
    max_color_temp_kelvin?: number;
    /** Current color temperature in Kelvins */
    color_temp_kelvin?: number;

    /** Brightness 0-255 */
    brightness?: number;

    /** Array [red, green, blue] */
    rgb_color?: number[];

    /** Array [hue, saturation] */
    hs_color?: number[];

    /** Array [x, y] */
    xy_color?: number[];

    /** Members of the group - set only on lights that represent a group (and only when the integration provides them). Read them with `LightGroups`. */
    entity_id?: string[];

    /** Members of the group or segments of the light (only some integrations). Read them with `LightGroups`. */
    group_entities?: string[];

    /** Set by the Hue integration on grouped lights (Hue room or zone) */
    is_hue_group?: boolean;

    /** Set by the deCONZ integration on its lights (true for groups) */
    is_deconz_group?: boolean;
}

export interface HassLabelInfo {
    label_id: string;
    name: string;
    icon?: string;
    color?: string;
    description?: string;
}

/** Icons of one entity type (translation key or device class) - the default one and those different for some states. */
export interface HassEntityIcons {
    default?: string;
    state?: Record<string, string>;
}

/** Category of the icons in `frontend/get_icons`: icons of an integration (domain -> translation key) or of a domain (device class, `_` = without it). */
export type HassIconCategory = 'entity' | 'entity_component';

export interface HassIconsResult<TIcons> {
    resources: Record<string, TIcons | undefined>;
}

/** Bit flags of `supported_features` of a light entity (HA `LightEntityFeature`). */
export enum HassLightEntityFeature {
    Transition = 32
}

export enum HassLightColorMode {
    unknown = 'unknown',

    /**
     * The light can only be turned on or off.
     * Must be the only mode in supported_modes.
     */
    onoff = 'onoff',

    /**
     * Brightness of the light can be set.
     * Must be the only mode in supported_modes.
     */
    brightness = 'brightness',

    /**
     * Brightness and White color temperature can be set.
     * (If this is active mode, it means the light is in white temp mode as opposed to possible color mode.)
     */
    color_temp = 'color_temp',

    /**
     * Brightness and Color can be set.
     * Color can be found in `hs_color` as (hue, saturation) tuple and can be set using parameter of the same name.
     */
    hs = 'hs',

    /**
     * Brightness and Color can be set.
     * Color can be found in `xy_color` as (x, y) tuple and can be set using parameter of the same name.
     */
    xy = 'xy',

    /**
     * Brightness and Color can be set.
     * Color can be found in `rgb_color` as (r, g, b) tuple (brightness not normalized) and can be set using parameter of the same name.
     */
    rgb = 'rgb',

    /**
     * Brightness and Color can be set.
     * Color can be found in `rgbw_color` as (r, g, b, w) tuple (brightness not normalized) and can be set using parameter of the same name.
     */
    rgbw = 'rgbw',

    /**
     * Brightness and Color can be set.
     * Color can be found in `rgbww_color` as (r, g, b, cw, ww) tuple (brightness not normalized) and can be set using parameter of the same name.
     */
    rgbww = 'rgbww',

    /**
     * The light can be set to white mode, using the parameter `white` and setting brightness.
     * Must *NOT* be the only mode in supported_modes.
     */
    white = 'white'
}

export interface HassLightEntity extends HassEntity {
    attributes: HassLightAttributes;
}

export interface HassSearchDeviceResult {
    area?: string[];
    automation?: string[];
    config_entry: string[];
    entity?: string[];
    scene?: string[];
}


export interface HaIcon extends LitElement {
    icon: string;
    /* private */ _loadIcon(): Promise<void>;
    /* private */ _path: string;
}

export interface HaControlSwitch extends LitElement {
    checked?: boolean;
}