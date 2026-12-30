import { css, nothing, unsafeCSS } from 'lit';
import { html, unsafeStatic } from 'lit/static-html.js';
import { HueLikeLightCardConfig } from '../types/config';
import { Consts } from '../types/consts';
import { Action, Action1 } from '../types/functions';
import { ILightContainer } from '../types/types-interface';
import { Background } from './colors/background';
import { Color } from './colors/color';
import { HaIcon, IHassWindow } from '../types/types-hass';
import { SliderType } from '../types/types-config';
import { HueMushroomSliderContainer } from '../controls/mushroom-slider-container';
import { HomeAssistant } from '../ha/types';
import { HassEntity } from 'home-assistant-js-websocket';
import { computeStateDisplay } from '../ha/common/entity/compute_state_display';
import { UNAVAILABLE, UNKNOWN } from '../ha/data/entity/entity';
import { LiveUpdateSession } from './live-update-session';

export class ViewUtils {

    /**
     * Variable set by the card (light color, foreground, shadow) that themes and card-mod can override.
     * The card writes its value to `--hue-default-<name>` and reads `--hue-<name>` first, so the public variable
     * set anywhere (theme, card-mod, even without !important) wins over the default one.
     * @param name Name without the prefix, e.g. 'background'.
     * @param fallback Used when neither is set.
     */
    public static getHueVar(name: string, fallback?: string): string {
        return `var(--hue-${name}, ${ViewUtils.getDefaultVar(name, fallback)})`;
    }

    /**
     * Variable set by the card (`--hue-default-<name>`) without a public variable to override it.
     * @param name Name without the prefix, e.g. 'light-background'.
     * @param fallback Used when it's not set.
     */
    public static getDefaultVar(name: string, fallback?: string): string {
        return fallback ? `var(--hue-default-${name}, ${fallback})` : `var(--hue-default-${name})`;
    }

    /**
     * Class for the element around the switch / slider that gives them the look of the Hue App (see ControlStyles).
     */
    public static readonly HueControlsClass = 'hue-controls';

    /**
     * Class for the card with the Hue borders (rounded corners and shadow).
     */
    public static readonly HueBordersClass = 'hue-borders';

    /**
     * Styles for the switch created by createSwitch and the slider created by createSlider - compose them into the styles
     * of every element that renders them. Inside of HueControlsClass they look like in the Hue App, otherwise
     * the HA variables are inherited, so the HA elements keep their theme colors.
     */
    public static readonly ControlStyles = css`
    .${unsafeCSS(ViewUtils.HueControlsClass)} {
        --hue-default-switch-color: ${unsafeCSS(Consts.ControlColor)};
        --hue-default-slider-color: ${unsafeCSS(Consts.ControlColor)};
    }
    ha-switch {
        --ha-switch-checked-thumb-background-color: ${unsafeCSS(ViewUtils.getHueVar('switch-color', 'inherit'))};
        --ha-switch-checked-thumb-border-color: ${unsafeCSS(ViewUtils.getHueVar('switch-color', 'inherit'))};
    }
    .${unsafeCSS(ViewUtils.HueControlsClass)} ha-switch {
        --ha-switch-background-color: ${unsafeCSS(Consts.ControlTrackColor)};
        --ha-switch-border-color: transparent;
        --ha-switch-thumb-background-color: ${unsafeCSS(Consts.ControlColor)};
        --ha-switch-thumb-border-color: ${unsafeCSS(Consts.ControlColor)};
        --ha-switch-checked-background-color: ${unsafeCSS(Consts.ControlTrackColor)};
        --ha-switch-checked-border-color: transparent;
    }
    ha-slider.brightness-slider {
        --ha-slider-indicator-color: ${unsafeCSS(ViewUtils.getHueVar('slider-color', 'inherit'))};
        --ha-slider-thumb-color: ${unsafeCSS(ViewUtils.getHueVar('slider-color', 'inherit'))};
    }
    .${unsafeCSS(ViewUtils.HueControlsClass)} ha-slider.brightness-slider {
        --ha-slider-track-color: ${unsafeCSS(Consts.ControlTrackColor)};
    }
    /* parts since HA 2025.10 (slider) and HA 2026.5 (switch), without them there is just no shadow */
    .${unsafeCSS(ViewUtils.HueControlsClass)} ha-switch::part(thumb),
    .${unsafeCSS(ViewUtils.HueControlsClass)} ha-slider.brightness-slider::part(thumb) {
        box-shadow: ${unsafeCSS(Consts.ControlShadow)};
    }
    /* brightness changed elsewhere (light transition, scene) moves the slider smoothly - not while it is dragged
       (:active for the mouse, a touch doesn't set it - the slider has its own state for dragging) */
    ha-slider.brightness-slider:not(:active, :state(dragging))::part(thumb),
    ha-slider.brightness-slider:not(:active, :state(dragging))::part(indicator) {
        transition: ${unsafeCSS(Consts.SliderTransition)};
    }
    /* the slider can't be moved (lights are off without allowZero) - no value tooltip on click (tooltip part since HA 2025.10), with the Hue controls also no thumb */
    ha-slider.brightness-slider[disabled]::part(tooltip) {
        display: none;
    }
    .${unsafeCSS(ViewUtils.HueControlsClass)} ha-slider.brightness-slider[disabled]::part(thumb) {
        visibility: hidden;
    }
    `;

    /**
     * Styles for the button created by createInfoEntity - compose them into the styles of every element that renders it.
     */
    public static readonly InfoEntityStyles = css`
    .info-entity {
        flex-shrink: 0;
        align-self: center;
        max-width: 130px;
        margin: 0;
        padding: 6px 10px;
        border: none;
        background: none;
        color: ${unsafeCSS(ViewUtils.getHueVar('text-color', Consts.ThemePrimaryTextColorVar))};
        font: inherit;
        font-size: 13px;
        font-weight: 500;
        line-height: normal;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        cursor: pointer;
        transition: ${unsafeCSS(Consts.TransitionDefault)};
    }
    `;

    /**
     * Creates switch for given ILightContainer.
     * @param onChange Be careful - this function is called on different scope, better pack your function to arrow call.
     */
    public static createSwitch(ctrl: ILightContainer, onChange: Action, switchOnScene?: string) {
        return html`
        <ha-switch
            .checked=${ctrl.isOn()}
            .disabled=${ctrl.isUnavailable()}
            .haptic=true
            @change=${(ev: Event) => ViewUtils.switchChanged(ev, ctrl, onChange, switchOnScene)}
        ></ha-switch>`;
    }

    /**
     * Creates slider for given ILightContainer and config.
     * @param onChange Be careful - this function is called on different scope, better pack your function to arrow call.
     * @param session Live updates of brightness while sliding - owned by the rendering element (it must stop it on teardown).
     */
    public static createSlider(ctrl: ILightContainer, config: HueLikeLightCardConfig, onChange: Action, session: LiveUpdateSession<number>) {

        // If the controller doesn't support brightness change or slider is disabled, the slider will not be created
        if (!ctrl.features.brightness || config.slider === SliderType.None)
            return nothing;

        const min = config.allowZero ? 0 : 1;
        const max = 100;
        const step = 1;
        const value = session.pinnedValue ?? ctrl.brightnessValue;
        const disabled = ctrl.isWaitingForScene() || (config.allowZero ? ctrl.isUnavailable() : ctrl.isOff());

        if (config.slider === SliderType.Mushroom) {
            return html`
                <${unsafeStatic(HueMushroomSliderContainer.ElementName)}
                    class="brightness-slider"
                    .min=${min}
                    .max=${max}
                    .step=${step}
                    .disabled=${disabled}
                    .value=${value}
                    .showActive=${true}
                    @current-change=${(ev: Event) => ViewUtils.sliderSliding(ev, ctrl, session)}
                    @change=${(ev: Event) => ViewUtils.sliderChanged(ev, ctrl, onChange, session)}
                />`;
        }

        return html`
        <ha-slider pin ignore-bar-touch
            class="brightness-slider"
            .min=${min}
            .max=${max}
            .step=${step}
            .disabled=${disabled}
            .value=${value}
            @input=${(ev: Event) => ViewUtils.sliderSliding(ev, ctrl, session)}
            @change=${(ev: Event) => ViewUtils.sliderChanged(ev, ctrl, onChange, session)}
        ></ha-slider>`;
    }

    /**
     * Creates the state of the entity shown next to the switch (config `infoEntity`).
     * @param onClick Gets the ID of the entity. Be careful - this function is called on different scope, better pack your function to arrow call.
     */
    public static createInfoEntity(hass: HomeAssistant, entityId: string | undefined, onClick: Action1<string>) {
        if (!entityId)
            return nothing;

        const entity = hass.states[entityId] as HassEntity | undefined;
        if (entity?.state === UNAVAILABLE || entity?.state === UNKNOWN)
            return nothing;

        return html`
        <button
            type="button"
            class="info-entity"
            .title=${entity?.attributes?.friendly_name ?? entityId}
            @click=${() => onClick(entityId)}
        >${ViewUtils.getEntityStateText(hass, entityId)}</button>`;
    }

    /**
     * @returns Slider value from its event - mushroom slider sends it in detail, ha-slider has it on target.
     * Mushroom slider sends current-change with undefined value when sliding ends - null is returned then.
     */
    private static getSliderValue(ev: Event): number | null {
        const rawValue = ev instanceof CustomEvent
            ? (ev as CustomEvent<{ value?: number } | undefined>).detail?.value
            : (ev.target as HTMLInputElement | null)?.value;
        if (rawValue == null)
            return null;

        const value = parseInt(rawValue.toString());
        return isNaN(value) ? null : value;
    }

    private static sliderSliding(ev: Event, ctrl: ILightContainer, session: LiveUpdateSession<number>) {
        const value = ViewUtils.getSliderValue(ev);
        if (value == null)
            return;

        const wasOn = ctrl.isOn();

        // 0 would turn the lights off during sliding - and sliding back up would then turn on all lights (also the ones that were off before)
        if (value > 0 && session.isEnabled) {
            // every value is shown on all controls right away, the session sends only the newest value it can
            ctrl.previewBrightnessValue(value);
        }

        session.update(value, v => {
            if (v > 0) {
                return ViewUtils.sendBrightness(ctrl, wasOn, v, ctrl.liveUpdateMinInterval);
            }
            return undefined;
        });
    }

    private static sliderChanged(ev: Event, ctrl: ILightContainer, onChange: Action, session: LiveUpdateSession<number>) {
        const value = ViewUtils.getSliderValue(ev);
        if (value != null) {
            const wasOn = ctrl.isOn();
            if (session.isEnabled) {
                ctrl.previewBrightnessValue(value);
            }

            session.commit(value, v => {
                // already sent by live update (e.g. single click fires both input and change)
                if (v !== session.lastSentValue) {
                    return ViewUtils.sendBrightness(ctrl, wasOn, v);
                }
                return undefined;
            });
        }

        // update styles
        onChange();
    }

    /**
     * Sends brightness that could wait in the session. Zero is always sent - its preview already shows the lights as off.
     * @param wasOn Whether the lights were on when the user set the value (before its preview) - when they went off meanwhile, the value is dropped (it would turn all of them on).
     */
    private static sendBrightness(ctrl: ILightContainer, wasOn: boolean, value: number, liveUpdateInterval?: number): Promise<void> | undefined {
        if (value > 0 && wasOn && ctrl.isOff())
            return undefined;

        return ctrl.setBrightnessValue(value, liveUpdateInterval);
    }

    private static switchChanged(ev: Event, ctrl: ILightContainer, onChange: Action, switchOnScene?: string) {
        const target = ev.target;
        if (!target)
            return;

        const checked = (target as HTMLInputElement).checked;
        if (checked) {
            ctrl.turnOn(switchOnScene);
        }
        else {
            ctrl.turnOff();
        }

        // update styles
        onChange();
    }

    /**
     * Calculates and returns background and foregound color (for actual light brightness).
     * Creates readable text on background with shadow based on current brightness.
     * @param ctrl Light controller
     * @param offBackground background used when all lights are off (null can be passed, and if used, null bg and fg will be returned)
     * @param assumeShadow If turned off, calculates foreground for max brightness (noShadow).
     * @param defaultColor Default color, if light does not provide his color.
     */
    public static calculateBackAndForeground(ctrl: ILightContainer, offBackground: Background | null, assumeShadow = true, defaultColor: Background | null = offBackground) {
        const currentBackground = ctrl.isOff() ? offBackground : (ctrl.getBackground() || defaultColor || offBackground);

        let foreground: Color | null;
        if (currentBackground == null) {
            foreground = null;
        }
        else {
            const fgx = ViewUtils.calculateForeground(ctrl, currentBackground, assumeShadow);
            foreground = fgx.foreground;
        }

        return {
            background: currentBackground,
            foreground: foreground
        };
    }

    /**
     * Calculates and returns foregound color for given background (and actual light brightness).
     * Creates readable text on background with shadow based on current brightness.
     * @param assumeShadow If turned off, calculates foreground for max brightness (noShadow).
     */
    private static calculateForeground(ctrl: ILightContainer, currentBackground: Background, assumeShadow = true) {

        let currentValue = ctrl.brightnessValue;
        // if the shadow is not present, act like the value is on max.
        if (!assumeShadow) {
            currentValue = 100;
        }

        const opacity = 1;
        const offset = ctrl.isOn() && currentValue > 50
            ? -(10 - ((currentValue - 50) / 5)) // offset: -10-0
            : 0;
        let foreground = ctrl.isOn() && currentValue <= 50
            ? Consts.LightColor // is on and under 50 => Light
            : currentBackground.getForeground(
                Consts.LightColor, // should be light
                Consts.DarkColor, // should be dark
                offset // offset for darker brightness
            );

        // make the dark little lighter, when Off
        if (ctrl.isOff()) {
            if (foreground === Consts.DarkColor) {
                foreground = Consts.DarkOffColor;
            }
            else {
                foreground = Consts.LightOffColor;
            }
        }

        return {
            foreground: foreground,
            opacity: opacity
        };
    }

    /**
     * Calculates default shadow for an element of the passed height, using passed ILightContainer state and config.
     * @param height Height of the element (see ElementHeight), 0 when not displayed - then returns an empty string.
     */
    public static calculateDefaultShadow(height: number, ctrl: ILightContainer, useOffShadow: boolean): string {
        if (ctrl.isOff())
            return useOffShadow ? 'inset 0px 0px 10px rgba(0,0,0,0.2)' : '0px 0px 0px white';

        if (!height)
            return '';
        const darkness = 100 - ctrl.brightnessValue;
        const coef = (height / 100);
        const spread = 20;
        const position = spread + (darkness * 0.95) * coef;
        let width = height / 2;
        if (darkness > 70) {
            width -= (width - 20) * (darkness - 70) / 30; // width: 20-clientHeight/2
        }
        let shadowDensity = 0.65;
        if (darkness > 60) {
            shadowDensity -= (shadowDensity - 0.5) * (darkness - 60) / 40; // shadowDensity: 0.5-0.65
        }

        return `inset 0px -${position}px ${width}px -${spread}px rgba(0,0,0,${shadowDensity})`;
    }

    /**
     * Adds shadow of the theme under the shadow of the card.
     * @returns Only the card shadow, when the theme value can't be in a shadow list (`none`, `0`) - it would invalidate the whole list.
     */
    public static addThemeShadow(shadow: string, themeShadow: string): string {
        if (!shadow || !themeShadow)
            return shadow;

        const shadows = `${shadow}, ${themeShadow}`;
        return CSS.supports('box-shadow', shadows) ? shadows : shadow;
    }

    /** Will return whether hue custom icons (https://github.com/arallsopp/hass-hue-icons) are installed */
    public static hasHueIcons(): boolean {
        const haWindow = (window as IHassWindow);

        return !!haWindow.customIcons && typeof haWindow.customIcons.hue === 'object';
    }

    /** Will set size of icon inside of HaIcon */
    public static setIconSize(haIcon: HaIcon, sizePx: number) {
        sizePx = Math.round(sizePx);
        if (haIcon?.updateComplete) {
            // wait for render
            haIcon.updateComplete.then(() => {
                const innerIcon = haIcon.renderRoot.children[0] as HTMLElement;
                innerIcon.style.setProperty('--mdc-icon-size', sizePx + 'px');
            });
        }
    }

    /**
     * @returns State of the entity formatted by Home Assistant (language, unit, precision), or an error indication when it doesn't exist.
     */
    public static getEntityStateText(hass: HomeAssistant, entityId: string): string {
        const entity = hass.states[entityId] as HassEntity | undefined;
        if (!entity)
            return `MISS[${entityId}]`;

        if (hass.formatEntityState)
            return hass.formatEntityState(entity);

        // fallback to old localize function
        if (hass.localize != null)
            return computeStateDisplay(hass.localize, entity, hass.locale, hass.config, hass.entities);

        return entity.state;
    }
}
