import { HomeAssistant } from '../ha/types';
import { HassEntity } from 'home-assistant-js-websocket';
import { Color } from '../core/colors/color';
import { ColorResolver } from '../core/colors/color-resolvers';
import { ensureEntityDomain } from './extensions';
import ColorThief from 'colorthief';
import { MaybeArray } from './types-helpers';
import { ActionConfig } from '../ha/data/lovelace/config/action';

export enum KnownIconSize {
    Big = 'big',
    Original = 'original',
    Small = 'small'
}

export enum SliderType {
    Default = 'default',
    None = 'none',
    Mushroom = 'mushroom'
}

/** @deprecated Values of the deprecated `onClickAction` option family; use `tap_action` & co. */
export enum ClickAction {
    Default = 'default',
    NoAction = 'none',
    TurnOn = 'turn-on',
    TurnOff = 'turn-off',
    MoreInfo = 'more-info',
    Scene = 'scene',
    HueScreen = 'hue-screen'
}

/** Part of the look taken from the Hue App (`hueStyle` and `hueScreenStyle` options). */
export type HueStylePart = 'borders' | 'colors' | 'controls' | 'offShadow';
/** Value of the `hueStyle` and `hueScreenStyle` options. */
export type HueStyleValue = boolean | HueStylePart[] | Partial<Record<HueStylePart, boolean>>;

export enum SceneOrder {
    Default = 'default',
    NameAsc = 'name-asc',
    NameDesc = 'name-desc'
}

export enum SceneProvider {
    HaScenes = 'ha-scenes',
    ScenePresets = 'scene-presets'
}

//#region CardActions

/** Actions of the card itself - on top of the HA actions (`more-info`, `navigate`, `perform-action`, ...). */
export interface TurnOnActionConfig {
    action: 'turn-on';
}

export interface TurnOffActionConfig {
    action: 'turn-off';
}

export interface HueScreenActionConfig {
    action: 'hue-screen';
}

export interface SceneActionConfig {
    action: 'scene';
    /** Entity id of the scene to activate. */
    scene: string;
}

/** `tap_action` & co. - HA action syntax extended by the actions of the card. */
export type CardActionConfig = ActionConfig | TurnOnActionConfig | TurnOffActionConfig | HueScreenActionConfig | SceneActionConfig;

/** Name of an action (`action` key) - the HA actions and the actions of the card. */
export type CardActionName = CardActionConfig['action'];

//#endregion

/** @deprecated Data of the deprecated `onClickAction` option family. */
export class ClickActionData {
    private readonly _onlyValue: string;
    private readonly _valueStore: Record<string, string>;

    public constructor(plainConfig: string | Record<string, string> | ClickActionData | undefined) {
        if (typeof plainConfig === 'string') {
            this._onlyValue = plainConfig;
        }
        else if (plainConfig instanceof ClickActionData) {
            // eslint-disable-next-line no-underscore-dangle
            this._onlyValue = plainConfig._onlyValue;
            // eslint-disable-next-line no-underscore-dangle
            this._valueStore = plainConfig._valueStore;
        }
        else {
            this._valueStore = plainConfig || {};
        }
    }

    /**
     * Gets data parameter from config.
     */
    public getData(key: string): string {
        if (this._onlyValue)
            return this._onlyValue;

        return this._valueStore[key];
    }
}

export class SceneConfig {
    public constructor(entity: string) {
        ensureEntityDomain(entity, 'scene');

        this.entity = entity;
    }

    public entity: string;
    public title?: string;
    public icon?: string;
    public color?: string;
    // TODO: add posibility to set color gradient

    public activation?: string;
    public activationData?: Record<string, unknown>;

    public getActivationService() {
        const defaultService = 'scene.turn_on';
        const service = this.activation || defaultService;
        const splitted = service.split('.');

        if (splitted.length !== 2) {
            throw new Error(`Unrecognized service '${service}'. The service should have 2 parts separated by '.' (dot). E.g.: '${defaultService}'`);
        }

        return splitted;
    }

    public getActivationData(): Record<string, unknown> {
        const result = { entity_id: this.entity } as Record<string, unknown>;

        if (this.activationData) {
            // insert data from config (it is possible to overwrite entity_id)
            for (const key in this.activationData) {
                if (Object.prototype.hasOwnProperty.call(this.activationData, key)) {
                    result[key] = this.activationData[key];
                }
            }
        }

        return result;
    }
}

export class SceneData {
    private _config: SceneConfig;
    private _hass: HomeAssistant;
    /** Missing while the scene has no state (not loaded yet, disabled or it doesn't exist). */
    private _entity?: HassEntity;
    private _pictureColor?: Color;

    public constructor(configOrEntityId: SceneConfig | string) {
        if (typeof configOrEntityId === 'string') {
            this._config = new SceneConfig(configOrEntityId);
        }
        else {
            this._config = configOrEntityId;
        }
    }

    /**
     * Will activate the scene with given entity id.
     * States of the lights are not changed here - only Home Assistant knows which lights the scene turns on.
     * @returns data of the activated scene.
     */
    public static activateScene(entityId: string, hass: HomeAssistant): SceneData {
        const scene = new SceneData(entityId);
        scene.hass = hass;
        scene.activate();
        return scene;
    }

    public set hass(value: HomeAssistant) {
        this._hass = value;
        this._entity = this._hass.states[this._config.entity];
    }

    /**
     * Will activate this scene
     */
    public activate() {
        this.ensureHass();

        const serviceParts = this._config.getActivationService();
        const data = this._config.getActivationData();

        this._hass.callService(serviceParts[0], serviceParts[1], data);
    }

    /**
     * @returns title from config, or the name of the scene without the title of the card; undefined while the scene has no state.
     */
    public getTitle(cardTitle: string): string | undefined {
        this.ensureHass();

        if (this._config.title)
            return this._config.title;

        // try to remove prefix of cardTitle from friendly name
        let friendlyName = this._entity?.attributes.friendly_name;
        if (cardTitle && friendlyName?.toLowerCase().indexOf(cardTitle.toLowerCase()) === 0) {
            // remove the cardTitle prefix from this scene name
            friendlyName = friendlyName.substring(cardTitle.length).trimStart();
        }

        return friendlyName;
    }

    /**
     * @returns path to entity_picture of scene entity, if set in HA.
     */
    public getPicture(): string | undefined {
        this.ensureHass();

        return this._entity?.attributes.entity_picture;
    }

    /**
     * @returns icon from config or from entity settings or passed defaultIcon.
     */
    public getIcon(defaultIcon: string | null = null): string | null {
        this.ensureHass();

        // if config has empty icon defined - return empty
        if (this._config.icon != null)
            return this._config.icon;

        return this._entity?.attributes.icon || defaultIcon;
    }

    /**
     * @returns color from config, or from picture, or undefined.
     */
    public getAccentColor(): Promise<Color | undefined> {
        this.ensureHass();

        return new Promise((resolve) => {

            if (this._config.color) {
                return resolve(ColorResolver.getColor(this._config.color));
            }

            if (this._pictureColor) {
                return resolve(this._pictureColor);
            }

            const picture = this.getPicture();
            if (picture) {
                const img = new Image();
                img.crossOrigin = '';
                img.src = picture;
                img.onload = () => {
                    const ct = new ColorThief();
                    const mainColor = ct.getColor(img);
                    this._pictureColor = new Color(mainColor[0], mainColor[1], mainColor[2]);

                    resolve(this._pictureColor);
                };
            }
            else {
                return resolve(undefined);
            }
        });
    }

    /**
     * @returns brightness value [0-100] of scene, if present in entity data.
     */
    public getBrightnessValue(): number | null {
        this.ensureHass();

        // the scene can be missing in the states (or might not have brightness attribute)
        const result = this._entity?.attributes.brightness;
        if (typeof result === 'number') {
            return Math.round((result / 255.0) * 100); // brightness is 0-255
        }
        return null;
    }

    private ensureHass() {
        if (!this._hass)
            throw new Error('Scene data not initialized - call setHass first!');
    }
}

export interface HueLikeLightCardConfigInterface extends HueLikeLightCardEntityConfigInterface {
    readonly entities?: string[] | HueLikeLightCardEntityConfigInterface[];
    readonly floor?: string;
    readonly area?: string;
    readonly label?: string;
    readonly groupEntity?: string;
    readonly expandGroups?: boolean;
    readonly description?: string;
    readonly iconSize?: string | number;
    readonly showSwitch?: boolean;
    readonly switchOnScene?: string;
    readonly infoEntity?: string;
    readonly slider?: string | SliderType;
    readonly scenes?: (string | SceneConfig)[];
    readonly sceneOrder?: SceneOrder;
    readonly sceneProvider?: MaybeArray<string | SceneProvider>;
    readonly sceneRows?: number;
    readonly lightRows?: number;
    readonly tap_action?: CardActionConfig;
    readonly hold_action?: CardActionConfig;
    readonly double_tap_action?: CardActionConfig;
    readonly on_tap_action?: CardActionConfig;
    readonly off_tap_action?: CardActionConfig;
    readonly on_hold_action?: CardActionConfig;
    readonly off_hold_action?: CardActionConfig;
    readonly on_double_tap_action?: CardActionConfig;
    readonly off_double_tap_action?: CardActionConfig;
    /** @deprecated use `off_tap_action` */
    readonly offClickAction?: ClickAction;
    /** @deprecated use `off_tap_action` */
    readonly offClickData?: string | Record<string, string> | ClickActionData;
    /** @deprecated use `on_tap_action` */
    readonly onClickAction?: ClickAction;
    /** @deprecated use `on_tap_action` */
    readonly onClickData?: string | Record<string, string> | ClickActionData;
    /** @deprecated use `off_hold_action` */
    readonly offHoldAction?: ClickAction;
    /** @deprecated use `off_hold_action` */
    readonly offHoldData?: string | Record<string, string> | ClickActionData;
    /** @deprecated use `on_hold_action` */
    readonly onHoldAction?: ClickAction;
    /** @deprecated use `on_hold_action` */
    readonly onHoldData?: string | Record<string, string> | ClickActionData;
    readonly allowZero?: boolean;
    readonly liveUpdate?: boolean;
    readonly theme?: string;
    readonly defaultColor?: string;
    readonly offColor?: string;
    readonly hueScreenBgColor?: string;
    readonly hueStyle?: HueStyleValue;
    readonly hueScreenStyle?: HueStyleValue;
    /** @deprecated use `hueStyle` */
    readonly offShadow?: boolean;
    /** @deprecated use `hueStyle` */
    readonly hueBorders?: boolean;
    readonly apiId?: string;
    readonly isVisible?: boolean;
    /** Support for card-mod styling */
    readonly style?: unknown;
    readonly card_mod?: unknown;
}

export interface HueLikeLightCardEntityConfigInterface {
    readonly entity?: string;
    readonly title?: string;
    readonly icon?: string;
}
