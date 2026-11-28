import { HomeAssistant } from 'custom-card-helpers';
import { IHassTextTemplate, ILightContainer, ILightFeatures, INotifyGeneric, ISingleLightContainer } from '../types/types-interface';
import { Background } from './colors/background';
import { Color } from './colors/color';
import { GlobalLights } from './global-lights';
import { HassTextTemplate, StaticTextTemplate } from './hass-text-template';
import { LightController } from './light-controller';
import { LightFeaturesCombined } from './light-features';
import { IconHelper } from './icon-helper';
import { localize } from '../localize/localize';
import { SceneData } from '../types/types-config';
import { Action2 } from '../types/functions';

/** Brightness of the controller and of its lit lights at some moment. */
interface BrightnessBaseline {
    value: number;
    litLights: [LightController, number][];
}

/**
 * Serves as a controller for lights in single area.
 * This can contain multiple lights even some interactions can be different.
 * (Instead of turnOn, activate scene).
 */
export class AreaLightController implements ILightContainer, INotifyGeneric<LightController> {
    private _hass: HomeAssistant;
    private _lightGroup?: LightController;
    private _lights: LightController[];
    private _lightsFeatures: LightFeaturesCombined;
    private _defaultColor: Color;
    private _countMap: Record<string, number>;

    public constructor(entity_ids: string[], defaultColor: Color, lightGroupEntityId?: string, countMap?: Record<string, number>) {
        // we need at least one
        if (!entity_ids.length)
            throw new Error('No entity specified.');

        this._defaultColor = defaultColor;
        this._countMap = countMap || {};
        this._lights = entity_ids.map(e => GlobalLights.getLightContainer(e));
        this._lightsFeatures = new LightFeaturesCombined(() => this._lights.map(l => l.features));
        if (lightGroupEntityId) {
            this._lightGroup = GlobalLights.getLightContainer(lightGroupEntityId);
        }
    }

    /**
     * @returns the default color (used when no light has color info).
     */
    public get defaultColor() {
        return this._defaultColor;
    }

    /**
     * @returns count of registered lights (adjusted by configured count values).
     */
    public get count() {
        return this._lights.reduce((sum, l) => sum + this.getLightCount(l), 0);
    }

    /**
     * @returns configured count value for given light (default 1).
     */
    private getLightCount(light: LightController): number {
        return this._countMap[light.getEntityId()] ?? 1;
    }

    /**
     * @returns all lit lights.
     */
    public getLitLights(): ISingleLightContainer[] {
        return this._lights.filter(l => l.isOn());
    }

    /**
     * @returns all lights in this controller.
     */
    public getLights(): ISingleLightContainer[] {
        return this._lights.map(l => l); // map will cause creation of new array
    }

    /**
     * Will register for light changed events.
     */
    public registerOnPropertyChanged(id: string, callback: Action2<(keyof LightController)[], LightController>, includeHass = false): void {
        this._lights.forEach(l => l.registerOnPropertyChanged(id, callback, includeHass));
    }

    /**
     * Will unregister light changed events.
     */
    public unregisterOnPropertyChanged(id: string): void {
        this._lights.forEach(l => l.unregisterOnPropertyChanged(id));
    }

    public set hass(hass: HomeAssistant) {
        this._hass = hass;
        this._lights.forEach(l => l.hass = hass);
        if (this._lightGroup) {
            this._lightGroup.hass = hass;
        }
    }
    public get hass() {
        return this._hass;
    }

    public isOn(): boolean {
        if (this._lightGroup) {
            return this._lightGroup.isOn();
        }
        return this._lights.some(l => l.isOn());
    }
    public isOff(): boolean {
        if (this._lightGroup) {
            return this._lightGroup.isOff();
        }
        return this._lights.every(l => l.isOff());
    }
    public isUnavailable(): boolean {
        if (this._lightGroup) {
            return this._lightGroup.isUnavailable();
        }
        return this._lights.every(l => l.isUnavailable());
    }
    public turnOn(scene?: string): void {
        // turning on/off ends the preview (also of lights not switched directly - e.g. through the group entity)
        this.releaseBrightnessPreview();

        if (this._lightGroup) {
            return this._lightGroup.turnOn(scene);
        }

        // if scene is passed, activate it once and pass data to all lights
        let sceneData: SceneData;
        if (scene) {
            sceneData = new SceneData(scene);
            sceneData.hass = this._hass;
            sceneData.activate();
        }

        this._lights.filter(l => l.isOff()).forEach(l => l.turnOn(sceneData));
    }
    public turnOff(): void {
        this.releaseBrightnessPreview();

        if (this._lightGroup) {
            return this._lightGroup.turnOff();
        }
        this._lights.filter(l => l.isOn()).forEach(l => l.turnOff());
    }

    public get brightnessValue() {
        return this.valueGetFactory();
    }
    public set brightnessValue(value: number) {
        this.setBrightnessValue(value);
    }

    public async setBrightnessValue(value: number, liveUpdateInterval?: number): Promise<void> {
        const lightValues = this.getLightBrightnessValues(value, this._previewBaseline ?? this.createBrightnessBaseline());
        await Promise.all(lightValues.map(([l, v]) => l.setBrightnessValue(v, liveUpdateInterval)));
    }

    /** Brightness of lights at the start of the preview - all preview steps are computed from it (rounding of small steps would accumulate otherwise). */
    private _previewBaseline: BrightnessBaseline | null = null;
    public previewBrightnessValue(value: number): void {
        this._previewBaseline ??= this.createBrightnessBaseline();
        this.getLightBrightnessValues(value, this._previewBaseline).forEach(([l, v]) => l.previewBrightnessValue(v));
    }
    public releaseBrightnessPreview(): void {
        this._previewBaseline = null;
        this._lights.forEach(l => l.releaseBrightnessPreview());
    }

    private createBrightnessBaseline(): BrightnessBaseline {
        return {
            value: this.brightnessValue,
            litLights: this._lights.filter(l => l.isOn()).map(l => [l, l.brightnessValue])
        };
    }

    /**
     * @returns brightness for each light to get the given brightness of this controller - the change is spread proportionally to the remaining range of each lit light.
     */
    private getLightBrightnessValues(value: number, baseline: BrightnessBaseline): [LightController, number][] {
        const litLights = baseline.litLights;
        // when only one light is on, set the value to that light
        if (litLights.length === 1) {
            return [[litLights[0][0], value]];
        }
        else if (litLights.length === 0) { // when no light is on, set value to all lights
            return this._lights.map(l => [l, value]);
        }

        // get percentage change of remaining value
        const oldValue = baseline.value;
        const valueChange = value - oldValue;
        const remainingValue = valueChange > 0 ? (100 - oldValue) : oldValue;
        const percentualChange = valueChange / remainingValue; // percentual of remaining

        // calculate the value for each light
        return litLights.map(([l, lightOldValue]) => {
            // if value of this light is the same as value of controller, set it exactly to value
            if (lightOldValue === oldValue) {
                return [l, value];
            }

            // get remaining part of this one light
            const remainingLightValue = valueChange > 0 ? (100 - lightOldValue) : lightOldValue;
            // compute value increment
            const lightValueChange = Math.round(remainingLightValue * percentualChange);
            // get new value
            let newValue = lightOldValue + lightValueChange;

            // don't let the value drop to zero, if the target value isn't exactly zero
            if (newValue < 1 && value > 0) {
                newValue = 1;
            }
            return [l, newValue];
        });
    }

    private valueGetFactory() {
        // get average from every light that is on
        let total = 0;
        let count = 0;
        this._lights.forEach(e => {
            if (e.isOn()) {
                count++;
                total += e.brightnessValue;
            }
        });
        if (count === 0)
            return 0;

        const value = total / count * 1.0;
        return value;
    }

    public getIcon(): string {
        if (this._lights.length === 1) {
            return this._lights[0].getIcon() || IconHelper.getIcon(this.count);
        }

        return IconHelper.getIcon(this.count);
    }

    public getTitle() {
        if (this._lightGroup) {
            return this._lightGroup.getTitle();
        }

        let title = '';
        for (let i = 0; i < this._lights.length && i < 3; i++) {
            if (i > 0) {
                title += ', ';
            }
            title += this._lights[i].getTitle();
        }
        if (this._lights.length > 3)
            title += ', ...';

        return new StaticTextTemplate(title);
    }

    /**
     * @returns localized description of how many lights are on.
     */
    public getDescription(description: string | undefined): IHassTextTemplate {
        const total = this.count;
        let lit = 0;
        this._lights.forEach(l => {
            if (l.isOn()) {
                lit += this.getLightCount(l);
            }
        });

        let result: string;

        if (description != null) {
            if (description) {
                result = description.replace('%s', lit.toString());
                return new HassTextTemplate(result);
            }
            result = '';
        }
        else if (lit === 0) {
            result = localize(this.hass, 'card.description.noLightsOn');
        }
        else if (lit === total) {
            result = localize(this.hass, 'card.description.allLightsOn');
        }
        else if (lit === 1) {
            result = localize(this.hass, 'card.description.oneLightOn');
        }
        else {
            result = localize(this.hass, 'card.description.someLightsAreOn', '%s', lit.toString());
        }

        return new StaticTextTemplate(result);
    }

    public getBackground(): Background | null {
        const backgrounds = this._lights.filter(l => l.isOn()).map(l => l.getBackground() || this._defaultColor);
        if (backgrounds.length === 0)
            return null;
        return new Background(backgrounds);
    }

    public getEntityId(): string {
        throw Error('Cannot get entity id from LightController');
    }

    /**
     * @returns entity if for more-info dialog fired on this area
     */
    public getMoreInfoEntityId(): string {
        let entityId;
        if (this._lightGroup){
            // use group entity, if available
            entityId = this._lightGroup.getEntityId();
        }
        else if (this.isOn()) {
            // if is on, get first onLight
            entityId = this.getLitLights()[0].getEntityId();
        }
        else {
            // simply return first light
            entityId = this._lights[0].getEntityId();
        }

        return entityId;
    }

    public get features(): ILightFeatures {
        return this._lightsFeatures;
    }

    public get liveUpdateMinInterval(): number {
        // live updates are sent to all lights together - the slowest light sets the pace
        return Math.max(...this._lights.map(l => l.liveUpdateMinInterval));
    }
}