import { STATE_RUNNING } from 'home-assistant-js-websocket';
import { HomeAssistant } from '../ha/types';
import { HassLightColorMode, HassLightEntity, HassLightEntityFeature } from '../types/types-hass';
import { ISingleLightContainer, ILightFeatures } from '../types/types-interface';
import { Background } from './colors/background';
import { Color } from './colors/color';
import { StaticTextTemplate } from './hass-text-template';
import { IconHelper } from './icon-helper';
import { LightFeatures } from './light-features';
import { NotifyBase } from './notify-base';
import { SceneData } from '../types/types-config';
import { LightState } from './light-state';
import { Consts } from '../types/consts';

/**
 * Serves as controller for single light.
 */
export class LightController extends NotifyBase<LightController> implements ISingleLightContainer {
    private _entity_id: string;
    protected _hass: HomeAssistant;
    protected _entity: HassLightEntity;
    private _entityFeatures: LightFeatures;
    private _domain: 'light' | 'switch';
    private readonly _lightState: LightState;
    private _defaultIcon: string | null = null; // HA icon if should be used

    public constructor(entity_id: string) {
        super();

        this._entity_id = entity_id;
        this._domain = entity_id.startsWith('switch.') ? 'switch' : 'light';
        this._lightState = new LightState({ state: 'unavailable' } as HassLightEntity);
    }

    public set hass(value: HomeAssistant) {
        const oldHass = this._hass as HomeAssistant | undefined;
        this._hass = value;
        if (!this._hass.states) {
            throw new Error('No \'states\' available on passed hass instance.');
        }

        // an entity can be missing for a while (Home Assistant is starting) - don't throw, HA would replace the card by its error card until the page is reloaded
        const newEntity = this._hass.states[this._entity_id] as HassLightEntity | undefined;
        const hasAppeared = !!newEntity && !oldHass?.states?.[this._entity_id];
        this._entity = newEntity ?? { entity_id: this._entity_id, state: 'unavailable', attributes: {} } as HassLightEntity;

        this._lightState.refresh(this._entity);
        this._entityFeatures = new LightFeatures(this._entity);
        this.raisePropertyChanged('hass');

        // hass is set on every change in Home Assistant, but the icon depends on the entity registry (and on attributes known since the first state)
        if (hasAppeared || oldHass?.entities !== value.entities) {
            this.updateDefaultIcon();
        }
    }

    private async updateDefaultIcon(): Promise<void> {
        if (this._entity.attributes.icon)
            return;

        const icon = await IconHelper.getEntityIcon(this._entity_id, this._entity, this._hass);
        if (icon !== this._defaultIcon) {
            this._defaultIcon = icon;
            this.raisePropertyChanged('getIcon');
        }
    }

    //#region Info

    public getLights(): ISingleLightContainer[] {
        return [this];
    }

    public getIcon() {
        return this._entity && (this._entity.attributes.icon || this._defaultIcon);
    }

    public getTitle() {
        return new StaticTextTemplate(this._entity.attributes.friendly_name ?? this._entity_id);
    }

    public getEntityId(): string {
        return this._entity_id;
    }

    /**
     * Home Assistant gives a state to every enabled entity from its registry when it starts, so a registered entity is only not loaded yet.
     * An entity that isn't registered (no unique ID, e.g. a group from YAML) can still come until Home Assistant is running.
     * @returns whether the entity doesn't exist or is disabled (disabled entities are not in `hass.entities`).
     */
    public isNotFound(): boolean {
        const { states, entities, config } = this._hass;
        return !states[this._entity_id] && config?.state === STATE_RUNNING && !!entities && !entities[this._entity_id];
    }

    public get features(): ILightFeatures {
        return this._entityFeatures;
    }

    public get liveUpdateMinInterval(): number {
        // Hue room/zone is a grouped_light on the bridge - Hue recommends at most 1 command per second for it.
        // Home Assistant confirms faster commands right away, but the bridge queues them and the lights lag behind (for seconds after a longer drag).
        if (this._entity?.attributes?.is_hue_group === true)
            return Consts.LiveUpdateHueGroupMinInterval;

        return Consts.LiveUpdateMinInterval;
    }

    /**
     * @returns ID(s) of the entities that changes of brightness and color are sent to.
     */
    protected getChangeTarget(): string | string[] {
        return this._entity_id;
    }

    //#endregion

    //#region StateCache

    private notifyTurnOn(): void {
        this._previewBrightnessValue = null;
        this._lightState.state = 'on';

        this.raisePropertyChanged('isOn', 'isOff', 'brightnessValue');
    }

    private notifyTurnOff(): void {
        this._previewBrightnessValue = null;
        this._lightState.state = 'off';
        this._lightState.brightnessValue = 0;

        this.raisePropertyChanged('isOn', 'isOff', 'brightnessValue');
    }

    private notifyBrightnessValueChanged(value: number): void {
        this._lightState.brightnessValue = value;
        this._lightState.state = value > 0 ? 'on' : 'off';

        this.raisePropertyChanged('isOn', 'isOff', 'brightnessValue');
    }

    private notifyColorTempChanged(value: number): void {
        this._lightState.colorTemp = value;
        this._lightState.colorMode = HassLightColorMode.color_temp;

        this.raisePropertyChanged('colorTemp', 'colorMode');
    }

    private notifyColorChanged(value: Color, mode: HassLightColorMode): void {
        this._lightState.colorTemp = null;
        this._lightState.colorMode = mode;
        this._lightState.color = value;

        this.raisePropertyChanged('colorTemp', 'colorMode', 'color');
    }

    //#endregion

    //#region State ON/OFF

    public isUnavailable(): boolean {
        return this._lightState.isUnavailable();
    }
    public isOn(): boolean {
        if (this._previewBrightnessValue != null)
            return this._previewBrightnessValue > 0;

        return this._lightState.isOn();
    }
    public isOff(): boolean {
        return !this.isOn();
    }
    public isWaitingForScene(): boolean {
        return false; // only a whole area shows an assumed state
    }
    public turnOn(scene?: string): void {
        if (scene) {
            this.releaseBrightnessPreview();
            SceneData.activateScene(scene, this._hass);
            return;
        }

        this.toggle(true);
    }
    public turnOff(): void {
        this.toggle(false);
    }
    private toggle(on: boolean) {
        if (this.isUnavailable())
            return;

        if (this._domain === 'switch') {
            // Switches do not support brightness
            if (on) {
                this.notifyTurnOn();
            }
            else {
                this.notifyTurnOff();
            }
            this._hass.callService('switch', on ? 'turn_on' : 'turn_off', { entity_id: this._entity_id });
            return;
        }

        // Light logic (existing)
        if (on) {
            this.notifyTurnOn();
        }
        else {
            this.notifyTurnOff();
        }
        this._hass.callService('light', on ? 'turn_on' : 'turn_off', { entity_id: this._entity_id });
    }

    //#endregion

    //#region Brightness Value

    public get brightnessValue() {
        return this._previewBrightnessValue ?? this._lightState.brightnessValue;
    }
    public set brightnessValue(value: number) {
        this.setBrightnessValue(value);
    }
    public async setBrightnessValue(value: number, liveUpdateInterval?: number): Promise<void> {
        if (this._domain === 'switch') {
            // Switches do not support brightness
            return;
        }

        value = LightController.clampBrightnessValue(value);
        const target = this.getChangeTarget(); // depends on the state before the change
        this.notifyBrightnessValueChanged(value);
        const brightness = Math.round((value / 100.0) * 255); // value is 0-100
        // HA types return the service response - the callers only await the call
        await this._hass.callService('light', 'turn_on', {
            entity_id: target,
            ['brightness']: brightness,
            ...this.getLiveUpdateTransition(liveUpdateInterval)
        });
    }

    private _previewBrightnessValue: number | null = null;
    public previewBrightnessValue(value: number): void {
        if (this._domain === 'switch' || this.isUnavailable())
            return;

        // kept in the controller (not in the state) - state from HA is replaced on every hass update
        this._previewBrightnessValue = LightController.clampBrightnessValue(value);
        this.raisePropertyChanged('isOn', 'isOff', 'brightnessValue');
    }
    public releaseBrightnessPreview(): void {
        if (this._previewBrightnessValue == null)
            return;

        this._previewBrightnessValue = null;
        this.raisePropertyChanged('isOn', 'isOff', 'brightnessValue');
    }

    private static clampBrightnessValue(value: number): number {
        // just to be sure
        if (value < 0)
            return 0;
        if (value > 100)
            return 100;
        return value;
    }

    //#endregion

    //#region Color mode

    public get colorMode(): HassLightColorMode {
        return this._lightState.colorMode;
    }

    public isColorModeColor(): boolean {
        return this._lightState.isColorModeColor();
    }

    public isColorModeTemp(): boolean {
        return this._lightState.isColorModeTemp();
    }

    //#endregion

    //#region Color Temp

    public get colorTemp(): number | null {
        return this._lightState.colorTemp;
    }
    public set colorTemp(newTemp: number | null) {
        this.setColorTemp(newTemp);
    }
    public async setColorTemp(newTemp: number | null, liveUpdateInterval?: number): Promise<void> {
        if (this._domain === 'switch') {
            // Switches do not support color temp
            return;
        }
        if (!newTemp)
            return;

        const minTemp = this._entityFeatures?.colorTempMinKelvin ?? Consts.DefaultMinKelvin;
        const maxTemp = this._entityFeatures?.colorTempMaxKelvin ?? Consts.DefaultMaxKelvin;

        // just to be sure
        if (newTemp < minTemp) {
            newTemp = minTemp;
        }
        else if (newTemp > maxTemp) {
            newTemp = maxTemp;
        }

        this.notifyColorTempChanged(newTemp);
        await this._hass.callService('light', 'turn_on', {
            entity_id: this.getChangeTarget(),
            ['color_temp_kelvin']: newTemp,
            //['kelvin']: newTemp, // Deprecated since 2025.1, removed in 2026.1
            ...this.getLiveUpdateTransition(liveUpdateInterval)
        });
    }

    //#endregion

    //#region Color

    public get color(): Color | null {
        return this._lightState.color;
    }
    public set color(newColor: Color | null) {
        this.setColor(newColor);
    }
    public async setColor(newColor: Color | null, liveUpdateInterval?: number): Promise<void> {
        if (this._domain === 'switch') {
            // Switches do not support color
            return;
        }
        if (!newColor)
            return;

        let mode: HassLightColorMode;
        const serviceData: Record<string, unknown> = { entity_id: this.getChangeTarget(), ...this.getLiveUpdateTransition(liveUpdateInterval) };
        if (newColor.getOriginalMode() === 'hsv') {
            mode = HassLightColorMode.hs;
            serviceData.hs_color = [newColor.getHue(), newColor.getSaturation() * 100];
        }
        else {
            mode = HassLightColorMode.rgb;
            serviceData.rgb_color = [newColor.getRed(), newColor.getGreen(), newColor.getBlue()];
        }

        this.notifyColorChanged(newColor, mode);
        await this._hass.callService('light', 'turn_on', serviceData);
    }

    //#endregion

    //#region Live update

    /**
     * @param liveUpdateInterval Interval (ms) of the live updates the sent value is part of.
     * @returns Service data with the interval as transition when it is longer than the default transition - the light changes smoothly until the next value comes.
     */
    private getLiveUpdateTransition(liveUpdateInterval?: number): Record<string, unknown> {
        if (liveUpdateInterval == null || liveUpdateInterval <= Consts.LiveUpdateDefaultTransition)
            return {};

        const features = this._entity?.attributes?.supported_features ?? 0;
        if ((features & HassLightEntityFeature.Transition) === 0)
            return {};

        return { transition: liveUpdateInterval / 1000 }; // in seconds
    }

    //#endregion

    private _lastBackground: Background;
    public getBackground(): Background | null {
        let temp: number | null;
        let color: Color | null;

        let bgColor: Color | null = null;
        if (this.isColorModeTemp() && (temp = this.colorTemp)) {
            const [r, g, b] = Color.hueTempToRgb(temp);
            bgColor = new Color(r, g, b);
        }
        else if (this.isColorModeColor() && (color = this.color)) {
            bgColor = color;
        }

        if (!bgColor) {
            if (this._lastBackground)
                return this._lastBackground;

            return null;
        }

        this._lastBackground = new Background([bgColor]);
        return this._lastBackground;
    }
}

