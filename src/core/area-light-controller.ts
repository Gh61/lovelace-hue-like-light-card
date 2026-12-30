import { HomeAssistant } from '../ha/types';
import { IHassTextTemplate, ILightContainer, ILightFeatures, ISingleLightContainer } from '../types/types-interface';
import { Background } from './colors/background';
import { Color } from './colors/color';
import { GlobalLights } from './global-lights';
import { HassTextTemplate, StaticTextTemplate } from './hass-text-template';
import { LightController } from './light-controller';
import { LightFeaturesCombined } from './light-features';
import { IconHelper } from './icon-helper';
import { NotifyBase } from './notify-base';
import { localize } from '../localize/localize';
import { SceneData } from '../types/types-config';
import { Action2 } from '../types/functions';
import { Consts } from '../types/consts';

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
export class AreaLightController extends NotifyBase<LightController> implements ILightContainer {
    private _hass: HomeAssistant;
    private _lightGroup?: LightController;
    private _lights: LightController[];
    /** Lights that the automatic title and icon are taken from. */
    private readonly _titleLights: LightController[];
    private _lightsFeatures: LightFeaturesCombined;
    private _defaultColor: Color;

    /**
     * @param titleEntityIds Entities that the automatic title and icon are taken from, when they differ from the controlled ones (e.g. a group replaced by its lights).
     */
    public constructor(hass: HomeAssistant, entity_ids: string[], defaultColor: Color, lightGroupEntityId?: string, titleEntityIds = entity_ids) {
        super();

        // we need at least one
        if (!entity_ids.length)
            throw new Error('No entity specified.');

        this._defaultColor = defaultColor;
        this._lights = entity_ids.map(e => GlobalLights.getLightContainer(e, hass));
        this._titleLights = titleEntityIds.map(e => GlobalLights.getLightContainer(e, hass));
        this._lightsFeatures = new LightFeaturesCombined(() => this._lights.map(l => l.features));
        if (lightGroupEntityId) {
            this._lightGroup = GlobalLights.getLightContainer(lightGroupEntityId, hass);
        }
    }

    /**
     * @returns the default color (used when no light has color info).
     */
    public get defaultColor() {
        return this._defaultColor;
    }

    /**
     * @returns count of registered lights.
     */
    public get count() {
        return this._lights.length;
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
     * @returns the lights together with those used only for the title and icon.
     */
    private getLightsWithTitleLights(): Set<LightController> {
        return new Set([...this._lights, ...this._titleLights]);
    }

    /**
     * @returns IDs of all used entities that don't exist or are disabled.
     */
    public getNotFoundEntityIds(): string[] {
        const lights = this.getLightsWithTitleLights();
        if (this._lightGroup) {
            lights.add(this._lightGroup);
        }
        return [...lights].filter(l => l.isNotFound()).map(l => l.getEntityId());
    }

    /**
     * Will register for changed events of the lights and of this controller (assumed state).
     */
    public override registerOnPropertyChanged(id: string, callback: Action2<(keyof LightController)[], LightController>, includeHass = false): void {
        super.registerOnPropertyChanged(id, callback, includeHass);
        this.getLightsWithTitleLights().forEach(l => l.registerOnPropertyChanged(id, callback, includeHass));
    }

    /**
     * Will unregister changed events of the lights and of this controller.
     */
    public override unregisterOnPropertyChanged(id: string): void {
        super.unregisterOnPropertyChanged(id);
        this.getLightsWithTitleLights().forEach(l => l.unregisterOnPropertyChanged(id));
    }

    public set hass(hass: HomeAssistant) {
        this._hass = hass;
        this.getLightsWithTitleLights().forEach(l => l.hass = hass);
        if (this._lightGroup) {
            this._lightGroup.hass = hass;
        }

        // the group can be reported later than its lights - the card would go off for a moment
        if (this._lights.some(l => l.isOn()) && (!this._lightGroup || this._lightGroup.isOn())) {
            this.setAssumedBrightness(null);
        }
    }
    public get hass() {
        return this._hass;
    }

    /** Brightness of the just activated scene - the area is shown as on until Home Assistant sends the real state (null when nothing is assumed). */
    private _assumedBrightness: number | null = null;
    private _assumedTimeout: ReturnType<typeof setTimeout>;

    private setAssumedBrightness(value: number | null): void {
        // re-set timer for clearing assumed value
        clearTimeout(this._assumedTimeout);
        if (value != null) {
            this._assumedTimeout = setTimeout(() => this.setAssumedBrightness(null), Consts.AssumedStateTimeout);
        }

        // when value changes, notify about possible changed values
        if (this._assumedBrightness !== value) {
            this._assumedBrightness = value;
            this.raisePropertyChanged('isOn', 'isOff', 'brightnessValue');
        }
    }

    public isWaitingForScene(): boolean {
        return this._assumedBrightness != null;
    }

    public isOn(): boolean {
        if (this.isWaitingForScene())
            return true;

        if (this._lightGroup) {
            return this._lightGroup.isOn();
        }
        return this._lights.some(l => l.isOn());
    }
    public isOff(): boolean {
        if (this.isWaitingForScene())
            return false;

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

        if (scene) {
            const sceneData = SceneData.activateScene(scene, this._hass);
            this.setAssumedBrightness(sceneData.getBrightnessValue() || 100);
            return;
        }

        if (this._lightGroup) {
            return this._lightGroup.turnOn();
        }

        this._lights.filter(l => l.isOff()).forEach(l => l.turnOn());
    }
    public turnOff(): void {
        this.releaseBrightnessPreview();

        // any light can be just turning on by the scene
        const lights = this.isWaitingForScene() ? this._lights : this._lights.filter(l => l.isOn());
        this.setAssumedBrightness(null);

        if (this._lightGroup) {
            return this._lightGroup.turnOff();
        }
        lights.forEach(l => l.turnOff());
    }

    public get brightnessValue() {
        return this.valueGetFactory();
    }
    public set brightnessValue(value: number) {
        this.setBrightnessValue(value);
    }

    public async setBrightnessValue(value: number, liveUpdateInterval?: number): Promise<void> {
        // during waiting for scene no brightness change is allowed (might be value from before the scene activation)
        if (this.isWaitingForScene())
            return;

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
        if (count === 0) {
            return this._assumedBrightness ?? 0;
        }

        const value = total / count * 1.0;
        return value;
    }

    public getIcon(): string {
        const icon = this._titleLights.length === 1 ? this._titleLights[0].getIcon() : null;
        return icon || IconHelper.getIcon(this._lights.length);
    }

    public getTitle() {
        if (this._lightGroup) {
            return this._lightGroup.getTitle();
        }

        let title = '';
        for (let i = 0; i < this._titleLights.length && i < 3; i++) {
            if (i > 0) {
                title += ', ';
            }
            title += this._titleLights[i].getTitle();
        }
        if (this._titleLights.length > 3)
            title += ', ...';

        return new StaticTextTemplate(title);
    }

    /**
     * @returns localized description of how many lights are on.
     */
    public getDescription(description: string | undefined): IHassTextTemplate {
        const total = this._lights.length;
        let lit = 0;
        this._lights.forEach(l => {
            if (l.isOn()) {
                lit++;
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
            if (this.isWaitingForScene()) {
                result = localize(this.hass, 'card.description.turningOn');
            }
            else {
                result = localize(this.hass, 'card.description.noLightsOn');
            }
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
        if (backgrounds.length === 0) {
            if (this.isWaitingForScene()) {
                return new Background([this._defaultColor]);
            }

            return null;
        }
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
        if (this._lightGroup) {
            // use group entity, if available
            entityId = this._lightGroup.getEntityId();
        }
        else {
            // get first onLight, or simply first light
            entityId = (this.getLitLights()[0] ?? this._lights[0]).getEntityId();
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