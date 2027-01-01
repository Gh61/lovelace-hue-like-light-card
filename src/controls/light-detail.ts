import { customElement, property } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { cache } from 'lit/directives/cache.js';
import { styleMap } from 'lit/directives/style-map.js';
import { IdLitElement } from '../core/id-lit-element';
import { Consts } from '../types/consts';
import { PropertyValues, css, unsafeCSS } from 'lit';
import { HueBrightnessRollup, IRollupValueChangeEventDetail } from './brightness-rollup';
import { HueColorTempPicker, IHueColorTempPickerEventDetail } from './color-temp-picker';
import { HueColorTempPickerMarker } from './color-temp-picker.marker';
import { HueColorTempModeSelector } from './color-temp-mode-selector';
import { HaControlSwitch } from '../types/types-hass';
import { HueBigSwitch } from './big-switch';
import { IconHelper } from '../core/icon-helper';
import { AreaLightController } from '../core/area-light-controller';
import { ILightContainer, ISingleLightContainer } from '../types/types-interface';
import { Action, Action1 } from '../types/functions';
import { Color } from '../core/colors/color';
import { LiveUpdateSession } from '../core/live-update-session';
import { TimeoutId } from '../types/types-helpers';

@customElement(HueLightDetail.ElementName)
export class HueLightDetail extends IdLitElement {
    /**
     * Name of this Element
     */
    public static readonly ElementName = 'hue-light-detail' + Consts.ElementPostfix;

    private _colorPicker: HueColorTempPicker;
    private _modeSelector: HueColorTempModeSelector;
    private _lightMarkerManager: LightMarkerManager;
    private _brightnessRollup: HueBrightnessRollup;

    public constructor() {
        super('HueLightDetail');

        this.hide(true);
    }

    @property()
    public areaController: AreaLightController;

    @property()
    public lightContainer: ILightContainer | null = null;

    /** Whether the lights are updated live while dragging - read once, when the first live update session is created. */
    public liveUpdate = true;

    private _brightnessSession: LiveUpdateSession<number> | null = null;
    private get brightnessSession() {
        // the interval follows the current container - the session is stopped when the container changes
        this._brightnessSession ??= new LiveUpdateSession<number>(this.liveUpdate, () => {
            this._brightnessPreviewContainer?.releaseBrightnessPreview();
            this._brightnessPreviewContainer = null;
            this.requestUpdate();
        }, () => this.lightContainer?.liveUpdateMinInterval ?? Consts.LiveUpdateMinInterval);
        return this._brightnessSession;
    }

    /** Container with previewed brightness - the light container can change before the preview is released. */
    private _brightnessPreviewContainer: ILightContainer | null = null;
    private previewBrightness(light: ILightContainer, value: number) {
        if (!this.brightnessSession.isEnabled)
            return;

        this._brightnessPreviewContainer = light;
        light.previewBrightnessValue(value);
    }

    /**
     * Called after new lightContainer is set.
     */
    private onLightContainerChanged() {
        // pinned brightness belongs to the previous container
        this._brightnessSession?.stop();

        if (!this.lightContainer)
            return;

        // render will solve this
        if (this.lightContainer.features.isEmpty()) {
            // only adjust size
            this.updateBigSwitchSize();
            return;
        }

        const lightFeatures = this.lightContainer.features;

        this._modeSelector.showColor = lightFeatures.color;
        this._modeSelector.showTemp = lightFeatures.colorTemp;
        if (lightFeatures.colorTemp &&
            lightFeatures.colorTempMinKelvin &&
            lightFeatures.colorTempMaxKelvin) {
            // set new temp range
            this._colorPicker.setTempRange(lightFeatures.colorTempMinKelvin, lightFeatures.colorTempMaxKelvin);
        }

        // show full-sized brightness picker
        if (lightFeatures.isOnlyBrightness()) {
            this._modeSelector.mode = 'brightness';
            this.toggleFullSizedBrightness(true);
        }
        else {
            this._modeSelector.selectPossibleMode();
            this.toggleFullSizedBrightness(false);
        }

        this.onLightContainerState(this.lightContainer, true);// set mode, when changing light

        // the previously selected light returns to the others - only now, the merging depends on the temp range
        this._lightMarkerManager.regroup();
    }

    private createAreaControllerMarkers() {
        if (this.areaController && this._lightMarkerManager) {
            this._lightMarkerManager.clear();
            this._lightMarkerManager.add(...this.areaController.getLights());
        }
    }

    private setLightContainerFromPicker(lights: ISingleLightContainer[]) {
        if (lights.length === 1) {
            this.lightContainer = lights[0];
        }
        else {
            const entities = lights.map(l => l.getEntityId());
            const controller = new AreaLightController(this.areaController.hass, entities, this.areaController.defaultColor);
            this.lightContainer = controller;
        }

        this.dispatchEvent(new Event('lightcontainer-change'));
    }

    private toggleFullSizedBrightness(show: boolean) {
        if (show) {
            this._colorPicker.style.display = 'none';
        }
        this.updateBrightnessRollupSize(show);
        if (!show) {
            this._colorPicker.style.display = '';
        }
    }

    private onLightContainerState(light: ILightContainer, activate = false) {
        // A light can change before the first render is done (the listeners are registered when the element is connected).
        // Nothing to update yet - the markers are created with the current state.
        if (!this._lightMarkerManager)
            return;

        const lights = light.getLights();
        let singleLight = null;
        if (lights.length === 1) {
            singleLight = lights[0];
        }

        if (singleLight) {
            this._lightMarkerManager.applyState(singleLight, !activate); // non active lights can be unmerged
        }

        // only apply current state if activating or the light is the selected one
        if (this.lightContainer === light) {

            // enable or disable brightness rollup
            this._brightnessRollup.enabled = light.isOn();
        }

        if (activate && singleLight) {

            if (singleLight.isColorModeColor()) {
                this._modeSelector.mode = 'color';
            }
            else if (singleLight.isColorModeTemp()) {
                this._modeSelector.mode = 'temp';
            }

            const marker = this._lightMarkerManager.getMarker(singleLight);
            marker?.setActive();
        }
    }

    private onColorChanging(ev: CustomEvent<IHueColorTempPickerEventDetail>) {
        // immediate change is fired also when the marker is moved by the code (state from HA) - only dragging is a user change
        if (ev.detail.marker.isDrag) {
            this._lightMarkerManager.updateColor(ev.detail);
        }
    }

    private onColorChanged(ev: CustomEvent<IHueColorTempPickerEventDetail>) {
        this._lightMarkerManager.commitColor(ev.detail);
    }

    public activate(light: ISingleLightContainer) {
        const marker = this._lightMarkerManager.getMarker(light);
        if (marker) {
            marker.setActive();
        }
    }

    /** Will show this element (with animation). */
    public show() {
        if (this._hideTimeout) {
            clearTimeout(this._hideTimeout);
            this._hideTimeout = null;
        }

        this.style.removeProperty('display');
        setTimeout(() => this.classList.add('visible'));
        this.updateColorPickerSize();

        // to allow the color marker to overflow parent div
        if (this.parentElement) {
            this.parentElement.style.overflow = 'visible';
        }

        // fire show event
        this.dispatchEvent(new CustomEvent('show'));
    }

    private _hideTimeout: TimeoutId | null;

    /** Will hide this element (with animation). */
    public hide(instant = false) {

        // check for visibility
        const wasVisible = this.classList.contains('visible');

        this.classList.remove('visible');
        if (this._hideTimeout) {
            clearTimeout(this._hideTimeout); // hidden again, only the last timer can be stopped by show
            this._hideTimeout = null;
        }
        if (instant) {
            this.style.display = 'none';
        }
        else {
            this._hideTimeout = setTimeout(() => {
                this._hideTimeout = null;
                this.style.display = 'none';
            }, 300);
        }

        // remove temporary overflow allowing
        if (this.parentElement) {
            this.parentElement.style.overflow = '';
        }

        // fire hide event (only when the element was visible)
        if (wasVisible) {
            this.dispatchEvent(new CustomEvent('hide'));
        }
    }

    private brightnessValueChanging(ev: CustomEvent<IRollupValueChangeEventDetail>) {
        const light = this.lightContainer;
        if (light) {
            this.previewBrightness(light, ev.detail.newValue);
            this.brightnessSession.update(ev.detail.newValue, v => light.setBrightnessValue(v, light.liveUpdateMinInterval));
        }
    }

    private brightnessValueChanged(ev: CustomEvent<IRollupValueChangeEventDetail>) {
        const light = this.lightContainer;
        if (light) {
            this.previewBrightness(light, ev.detail.newValue);
            this.brightnessSession.commit(ev.detail.newValue, v => {
                // already sent by live update (e.g. end of wheel change)
                if (v !== this.brightnessSession.lastSentValue) {
                    return light.setBrightnessValue(v);
                }
                return undefined;
            });
        }
    }

    private registerLightsPropertyChanged(areaController: AreaLightController) {
        areaController.getLights().forEach(l => {
            l.registerOnPropertyChanged(this._elementId, () => {
                this.onLightContainerState(l);
                this.requestUpdate();
            }, /* includeHass: */ true);
        });
    }

    private unregisterLightsPropertyChanged(areaController: AreaLightController) {
        areaController.getLights().forEach(l => l.unregisterOnPropertyChanged(this._elementId));
    }

    protected override updated(changedProps: PropertyValues<HueLightDetail>): void {
        // register all lights from controller
        if (changedProps.has('areaController')) {
            const oldValue = changedProps.get('areaController') as AreaLightController | null;
            if (oldValue) {
                this.unregisterLightsPropertyChanged(oldValue);
            }
            if (this.areaController) {
                this.registerLightsPropertyChanged(this.areaController);
                this.createAreaControllerMarkers();
            }
        }

        // register all lights from controller
        if (changedProps.has('lightContainer')) {
            if (this.areaController) {
                this.onLightContainerChanged();
            }
        }
    }

    private static readonly colorPickerMarginTop = 40;
    private static readonly colorPickerMarginBottom = 20;
    private static readonly rollupHeight = HueColorTempModeSelector.totalHeight;
    private static readonly rollupWidth = HueColorTempModeSelector.totalHeight / 2 * 3;
    private static readonly rollupHeightOpen = 200;
    private static readonly rollupIconSize = 24;
    private static readonly rollupBigIconSize = 30;
    private static readonly selectorPadding = 24;
    private static readonly selectorBottom = 0;

    public static override styles = css`
    :host {
        margin-top: -30px;
        opacity: 0;
        transition:${unsafeCSS(Consts.TransitionDefault)};
        transition-property: opacity, margin-top; /* not the height - the picker is sized by it right after it's set */
    }
    :host(.visible) {
        margin-top: 0;
        opacity: 1;
    }

    .back-button {
        color: var(--hue-screen-back-button-color, white);
        position: absolute;
        top: 10px;
        left: 10px;
    }
    .color-picker {
        display: block;
        margin: ${HueLightDetail.colorPickerMarginTop}px auto ${HueLightDetail.colorPickerMarginBottom}px auto;
    }
    .mode-selector {
        position: absolute;
        bottom: ${HueLightDetail.selectorBottom}px;
        left: ${HueLightDetail.selectorPadding}px;
    }
    .brightness-rollup {
        position: absolute;
        bottom: ${HueLightDetail.selectorBottom}px;
        right: ${HueLightDetail.selectorPadding}px;
    }
    .brightness-rollup.full-size {
        position:static;
        display:block;
        margin: ${HueLightDetail.colorPickerMarginTop - 25}px auto ${HueLightDetail.colorPickerMarginBottom}px auto;
    }
    .light-switch {
        margin: ${HueLightDetail.colorPickerMarginTop}px auto ${HueLightDetail.colorPickerMarginBottom}px auto;
    }
    `;

    private _lastRenderedContainer: ILightContainer | null;
    protected override render() {
        this._lastRenderedContainer = this.lightContainer || this._lastRenderedContainer;
        const onlySwitch = this._lastRenderedContainer?.features.isEmpty() === true;

        return html`
        <div>
            <ha-icon-button-prev class='back-button' @click=${() => this.hide()}></ha-icon-button-prev>
            ${cache(onlySwitch ? this.createSwitchDetail() : this.createFullDetail())}
        </div>`;
    }

    private onSwitch(ctrl: ILightContainer, ev: Event) {
        const target = ev.target as HaControlSwitch;
        if (!target)
            return;

        const checked = target.checked;
        if (checked) {
            ctrl.turnOn();
        }
        else {
            ctrl.turnOff();
        }
    }

    private createSwitchDetail() {
        const light = this._lastRenderedContainer!;
        const colors = {
            '--control-switch-on-color': Consts.WarmColor,
            '--control-switch-off-color': `var(--hue-tile-off-color, var(--hue-default-tile-off-color, ${Consts.OffColor}))`
        };

        return html`
            <${unsafeStatic(HueBigSwitch.ElementName)} class='light-switch'
                vertical
                reversed
                .checked=${light.isOn()}
                .showHandle=${!light.isUnavailable()}
                @change=${(ev: Event) => this.onSwitch(light, ev)}
                style=${styleMap(colors)}
                .disabled=${light.isUnavailable()}
            >
                <ha-icon icon="mdi:power-on" slot="icon-on"></ha-icon>
                <ha-icon icon="mdi:power-off" slot="icon-off"></ha-icon>
            </${unsafeStatic(HueBigSwitch.ElementName)}>
        `;
    }

    private createFullDetail() {
        const value = this._brightnessSession?.pinnedValue ?? this._lastRenderedContainer?.brightnessValue ?? 100;

        return html`
            <${unsafeStatic(HueColorTempPicker.ElementName)} class='color-picker'
                @immediate-value-change=${(ev: CustomEvent) => this.onColorChanging(ev)}
                @change=${(ev: CustomEvent) => this.onColorChanged(ev)}
            >
            </${unsafeStatic(HueColorTempPicker.ElementName)}>
            <${unsafeStatic(HueColorTempModeSelector.ElementName)} class='mode-selector'>
            </${unsafeStatic(HueColorTempModeSelector.ElementName)}>
            <${unsafeStatic(HueBrightnessRollup.ElementName)} class='brightness-rollup'
                width='${HueLightDetail.rollupWidth}'
                height='${HueLightDetail.rollupHeight}'
                heightOpened='${HueLightDetail.rollupHeightOpen}'
                iconSize='${HueLightDetail.rollupIconSize}'
                .value=${value}
                @immediate-value-change=${(ev: CustomEvent) => this.brightnessValueChanging(ev)}
                @change=${(ev: CustomEvent) => this.brightnessValueChanged(ev)}
            >
            </${unsafeStatic(HueBrightnessRollup.ElementName)}>
        `;
    }

    public override connectedCallback(): void {
        super.connectedCallback();

        if (this.areaController) {
            this.registerLightsPropertyChanged(this.areaController);
        }

        this.updateComplete.then(() => {
            if (!this._colorPicker) {
                this._colorPicker = this.renderRoot.querySelector('.color-picker') as HueColorTempPicker;
                this._lightMarkerManager = new LightMarkerManager(this._colorPicker, this.liveUpdate, l => this.setLightContainerFromPicker(l));
                this.createAreaControllerMarkers();
            }

            // get mode-selector and give it colorPicker
            if (!this._modeSelector) {
                this._modeSelector = this.renderRoot.querySelector('.mode-selector') as HueColorTempModeSelector;
                this._modeSelector.colorPicker = this._colorPicker;
            }

            if (!this._brightnessRollup) {
                this._brightnessRollup = this.renderRoot.querySelector('.brightness-rollup') as HueBrightnessRollup;
            }
        });
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();

        if (this.areaController) {
            this.unregisterLightsPropertyChanged(this.areaController);
        }

        this._brightnessSession?.stop();
        this._lightMarkerManager?.stopLiveUpdates();
    }

    private updateColorPickerSize(): void {
        const colorPicker = this.renderRoot.querySelector('.color-picker') as HueColorTempPicker;
        if (!colorPicker)
            return;

        const size = this.getPickerSize();
        if (!size) // not rendered
            return;

        colorPicker.style.width = size + 'px';
        colorPicker.style.height = size + 'px';

        // if there is more vertical space, move the color wheel to the center
        const verticalSpace = this.clientHeight - size - (HueLightDetail.colorPickerMarginTop + HueLightDetail.colorPickerMarginBottom);
        if (verticalSpace > 0) {
            const addMargin = verticalSpace / 2;
            colorPicker.style.marginTop = (HueLightDetail.colorPickerMarginTop + addMargin) + 'px';
            colorPicker.style.marginBottom = (HueLightDetail.colorPickerMarginBottom + addMargin) + 'px';
        }
        else {
            colorPicker.style.marginTop = '';
            colorPicker.style.marginBottom = '';
        }
    }

    private updateBrightnessRollupSize(setFullSize: boolean): void {
        const rollup = this.renderRoot.querySelector('.brightness-rollup') as HueBrightnessRollup;
        if (!rollup)
            return;

        const size = this.getPickerSize();
        if (!size) // not rendered
            return;

        rollup.classList.toggle('full-size', setFullSize);
        if (setFullSize) {
            let rollupSize = size / 3;
            // need to ensure, there's enough space for "100 %" label above rollup
            if (rollupSize < 56)
                rollupSize = 56;

            rollup.style.width = rollupSize + 'px';
            rollup.width = rollupSize;
            rollup.height = rollup.heightOpened = size;
            rollup.iconSize = HueLightDetail.rollupBigIconSize;
        }
        else {
            rollup.style.width = '';
            rollup.width = HueLightDetail.rollupWidth;
            rollup.height = HueLightDetail.rollupHeight;
            rollup.heightOpened = HueLightDetail.rollupHeightOpen;
            rollup.iconSize = HueLightDetail.rollupIconSize;
        }
    }

    private updateBigSwitchSize(): void {
        const lightSwitch = this.renderRoot.querySelector('.light-switch') as HueBrightnessRollup;
        if (!lightSwitch)
            return;

        const size = this.getPickerSize();
        if (!size) // not rendered
            return;

        let width = size / 3;
        if (width < 60) {
            width = 60;
        }
        const widthPx = width + 'px';
        lightSwitch.style.width = widthPx;
        lightSwitch.style.setProperty(
            '--control-switch-thickness',
            widthPx
        );
        lightSwitch.style.height = size + 'px';
    }

    private getPickerSize(): number | null {
        const maxSize = Math.min(this.clientHeight, this.clientWidth);
        if (maxSize === 0) // not rendered
            return null;
        const size = maxSize - (HueLightDetail.colorPickerMarginTop + HueLightDetail.colorPickerMarginBottom);
        return size;
    }
}

/** Connects the lights with their markers in the color picker. */
export class LightMarkerManager {
    private static readonly MarkerOffColor = new Color(0, 0, 0);
    private static readonly MarkerUnavailableColor = new Color(102, 102, 102);

    private _markerToLight: Record<string, ISingleLightContainer>;
    private _lightToMarker: Record<string, HueColorTempPickerMarker>;
    private _lightToSession: Record<string, LiveUpdateSession<IHueColorTempPickerEventDetail>> = {};
    private _picker: HueColorTempPicker;
    private readonly _liveUpdate: boolean;
    private _onMarkerActivation: Action1<ISingleLightContainer[]>;
    private _stateUpdateSuspended = false;

    public constructor(picker: HueColorTempPicker, liveUpdate: boolean, onMarkerActivation: Action1<ISingleLightContainer[]>) {
        this._picker = picker;
        this._liveUpdate = liveUpdate;
        this._onMarkerActivation = onMarkerActivation;

        this._picker.addEventListener('activemarkers-change', _ => {
            const markers = this._picker.getActiveMarkers();
            const lights = markers.map(m => this.getLight(m)).filter(m => !!m);
            if (lights.length) {
                // could not resolve markers to lights - event fired probably after adding new marker
                this._onMarkerActivation(lights);
            }
        });

        this.clear();
    }

    public add(...lights: ISingleLightContainer[]) {
        lights.forEach(light => {
            // no marker for light without color/temp features
            if (light.features.isEmpty() || light.features.isOnlyBrightness())
                return;

            const marker = this._picker.addMarker(light.getEntityId());
            marker.icon = light.getIcon() || IconHelper.getIcon(1);

            // fixed mode for lights that supports only single mode
            if (!light.features.color && light.features.colorTemp) {
                marker.fixedMode = 'temp';
            }
            else if (light.features.color && !light.features.colorTemp) {
                marker.fixedMode = 'color';
            }

            this._markerToLight[marker.name] = light;
            this._lightToMarker[light.getEntityId()] = marker;

            this.applyState(light);
        });

        // try merge newly added markers
        this._picker.tryMergeMarkers();
    }

    /** Merges the markers of all lights with the same value, except the selected ones. */
    public regroup() {
        // merging changes the values of the markers, a marker that left a group has to show its light again
        Object.values(this._markerToLight).forEach(light => this.applyState(light));
        this._picker.tryMergeMarkers();
    }

    /** Applies color from the dragged marker to its light - through its live update session. */
    public updateColor(detail: IHueColorTempPickerEventDetail) {
        const light = this.getLight(detail.marker);
        if (light) {
            this.getSession(light).update(detail, d => this.applyColor(light, d, light.liveUpdateMinInterval));
        }
    }

    /** Applies the final color from the marker to its light (drag finished). */
    public commitColor(detail: IHueColorTempPickerEventDetail) {
        const light = this.getLight(detail.marker);
        if (light) {
            this.getSession(light).commit(detail, d => this.applyColor(light, d));
        }
    }

    /** Stops all pending live updates and releases all pinned markers. */
    public stopLiveUpdates() {
        Object.values(this._lightToSession).forEach(t => t.stop());
    }

    private getSession(light: ISingleLightContainer) {
        const entityId = light.getEntityId();
        // when released, the marker should show the real state again
        this._lightToSession[entityId] ??= new LiveUpdateSession<IHueColorTempPickerEventDetail>(this._liveUpdate, () => this.applyState(light), () => light.liveUpdateMinInterval);
        return this._lightToSession[entityId];
    }

    /** @param liveUpdateInterval Interval (ms) of the live updates, only while dragging. */
    private applyColor(light: ISingleLightContainer, detail: IHueColorTempPickerEventDetail, liveUpdateInterval?: number): Promise<void> {
        let result = Promise.resolve();
        this.suspendStateUpdate(() => {
            if (detail.mode === 'temp') {
                result = light.setColorTemp(detail.newTemp, liveUpdateInterval);
            }
            else if (detail.mode === 'color') {
                result = light.setColor(detail.newColor, liveUpdateInterval);
            }
        });
        return result;
    }

    public suspendStateUpdate(action: Action) {
        this._stateUpdateSuspended = true;
        try {
            action();
        }
        finally {
            this._stateUpdateSuspended = false;
        }
    }

    /** Will apply current light state to corresponding marker. */
    public applyState(light: ISingleLightContainer, mergingPossible = false) {
        if (this._stateUpdateSuspended)
            return;

        // marker is showing the value set by user, until the state from HA catches up
        if (this._lightToSession[light.getEntityId()]?.isPinned)
            return;

        const marker = this.getMarker(light);
        if (!marker || marker.isDrag)
            return;

        // the marker could not be merged while its light was off
        let changed = marker.isOff && light.isOn();

        if (light.isColorModeColor()) {
            changed = changed || marker.mode !== 'color';
            if (light.color) {
                changed = changed || marker.color.toString() !== light.color.toString();
                marker.color = light.color;
            }
        }
        else if (light.isColorModeTemp()) {
            changed = changed || marker.mode !== 'temp';
            if (light.colorTemp) {
                changed = changed || marker.temp !== light.colorTemp;
                marker.temp = light.colorTemp;
            }
        }

        // show marker as off
        marker.isOff = !light.isOn(); // unavailable state will be also off
        marker.offColor = light.isUnavailable() ? LightMarkerManager.MarkerUnavailableColor : LightMarkerManager.MarkerOffColor;

        // unmerge/remerge
        if (mergingPossible && !marker.isActive && changed) { // do not merge single active marker and merge only changed values
            if (this._picker.shouldUnmergeMarker(marker)) {
                this._picker.unmergeMarker(marker);
            }
            this._picker.tryMergeMarkers(marker);
        }
    }

    public getLight(marker: HueColorTempPickerMarker) {
        return this._markerToLight[marker.name];
    }

    public getMarker(light: ISingleLightContainer) {
        return this._lightToMarker[light.getEntityId()];
    }

    /** Will delete all items from this map. */
    public clear() {
        this.stopLiveUpdates();
        this._markerToLight = {};
        this._lightToMarker = {};
        this._lightToSession = {};
        this._picker.clearMarkers();
    }
}