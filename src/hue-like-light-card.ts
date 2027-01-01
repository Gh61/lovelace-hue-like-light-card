import { HomeAssistant } from './ha/types';
import { LovelaceCard, LovelaceCardEditor } from './ha/panels/lovelace/types';
import { LovelaceCardConfig } from './ha/data/lovelace/config/card';
import { css, html, nothing, unsafeCSS, PropertyValues } from 'lit';
import { classMap } from 'lit-html/directives/class-map.js';
import { customElement } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { ActionHandler } from './core/action-handler';
import { ConsoleLogger } from './core/console-logger';
import { CardPicker } from './core/card-picker';
import { Background } from './core/colors/background';
import { AreaLightController } from './core/area-light-controller';
import { ViewUtils } from './core/view-utils';
import { HueLikeLightCardConfig } from './types/config';
import { Consts } from './types/consts';
import { nameof } from './types/extensions';
import { ThemeHelper } from './types/theme-helper';
import { IHassWindow } from './types/types-hass';
import { HueLikeLightCardConfigInterface, KnownIconSize } from './types/types-config';
import { ErrorInfo } from './core/error-info';
import { Action, AsyncAction } from './types/functions';
import { VersionNotifier } from './version-notifier';
import { ActionHandlerEvent } from './ha/data/lovelace/action_handler';
import { gestureActions } from './directives/gesture-actions';
import { IdLitElement } from './core/id-lit-element';
import { HueApiProvider } from './core/api-provider';
import { localize } from './localize/localize';
import { ICardApi } from './types/types-api';
import { ElementHeight } from './core/element-height';
import { BackgroundTransition } from './core/background-transition';
import { LiveUpdateSession } from './core/live-update-session';
import { HueScreenPreview } from './controls/hue-screen-preview';
import { HueLikeLightCardEditor } from './editor/card-editor';
import { EditorState } from './editor/editor-state';

const log = new ConsoleLogger('HueLikeLightCard');

// Show version info in console
VersionNotifier.toConsole();

// This puts card into the UI card picker dialog
(window as IHassWindow).customCards = (window as IHassWindow).customCards || [];
(window as IHassWindow).customCards!.push({
    type: Consts.CardElementName,
    name: Consts.CardName,
    description: Consts.CardDescription,
    preview: true,
    getEntitySuggestion: CardPicker.getEntitySuggestion
});

@customElement(Consts.CardElementName)
export class HueLikeLightCard extends IdLitElement implements LovelaceCard {
    private readonly _backgroundTransition = new BackgroundTransition(this, '--hue-default-background');
    private readonly _cardHeight = new ElementHeight(() => this.updateStylesInner(false));
    private _themeShadow = '';
    private _themeShadowFrame: number | null = null;
    private _plainConfig?: unknown;
    private _config?: HueLikeLightCardConfig;
    private _hass?: HomeAssistant;
    private _ctrl?: AreaLightController;
    private _sliderSession?: LiveUpdateSession<number>;
    private _ctrlListenerRegistered = false;
    private _actionHandler?: ActionHandler;
    private _error?: ErrorInfo;
    private _apiUnregister?: Action;
    private _editorUnregister?: Action;

    public constructor() {
        super('HueLikeLightCard');
    }

    /**
     * Off background color.
     * Null for theme color.
     */
    private _offBackground: Background | null;

    public set hass(hass: HomeAssistant | undefined) {
        if (!hass)
            return;

        const oldHass = this._hass;
        this._hass = hass; // save hass instance

        // set hass instance where needed
        this.trySetHassWhereNeeded();

        // custom @property() implementation
        this.requestUpdate(nameof(this, 'hass'), oldHass);
    }
    public get hass() {
        return this._hass;
    }

    /** The card shows the error. HA gets it only from a synchronous action, nobody would catch it from an asynchronous one. */
    private catchErrors(action: Action | AsyncAction) {
        const showError = (e: unknown) => {
            this._error = new ErrorInfo(e);
            this.requestUpdate(); // render error
        };

        try {
            this._error = undefined;

            if (action.constructor.name === 'AsyncFunction') {
                (action as AsyncAction)().catch(e => {
                    showError(e);
                    log.error('The card can\'t be initialized.', e);
                });
            }
            else {
                action();
            }
        }
        catch (e) {
            showError(e);
            throw e;
        }
    }

    public setConfig(plainConfig: HueLikeLightCardConfigInterface | LovelaceCardConfig) {
        this._plainConfig = plainConfig;
        this.catchErrors(() => {
            const oldConfig = this._config;
            this._config = new HueLikeLightCardConfig(plainConfig as HueLikeLightCardConfigInterface);

            // the controller needs hass to be created
            if (this._config.isInitialized && this.hass) {
                this.useInitializedConfig(oldConfig);
            }
            else {
                this._oldConfig = oldConfig;
                this._configInitPending = true;
                // try to call init immediately (if hass is present)
                this.tryInitializeConfig(this.hass);
            }
        });
    }

    private _oldConfig?: HueLikeLightCardConfig;
    private _configInitPending = false;

    private tryInitializeConfig(hass: HomeAssistant | undefined) {
        if (!hass || !this._configInitPending)
            return;

        // HA sets hass before the registries are loaded (null until then) - the init reads names of areas and floors
        // and tells disabled lights from those not loaded yet by the entities
        if (hass.entities === null || hass.areas === null || hass.floors === null)
            return;

        const oldConfig = this._oldConfig;

        // no longer pending
        this._configInitPending = false;
        this._oldConfig = undefined;

        this.catchErrors(async () => {
            // try to init the config
            await this._config!.init(hass);

            // if it ended up well, use the initialized config
            this.useInitializedConfig(oldConfig);
        });
    }

    private useInitializedConfig(oldConfig: HueLikeLightCardConfig | undefined) {
        if (this._config?.isInitialized !== true)
            throw new Error('Config is not initialized.');
        if (!this.hass)
            throw new Error('Hass is not set.');

        // stop listening to the replaced controller - updated() registers on the new one
        this.unregisterCtrlListener();

        const ctrl = new AreaLightController(this.hass, this._config.getEntities().getIdList(), this._config.getDefaultColor(), this._config.groupEntity, this._config.getOriginalEntityIds());
        this._ctrl = ctrl;
        this._sliderSession?.stop();
        this._sliderSession = new LiveUpdateSession<number>(this._config.liveUpdate, () => {
            ctrl.releaseBrightnessPreview();
            this.onChangeHandler();
        }, () => ctrl.liveUpdateMinInterval);
        this._actionHandler = new ActionHandler(this._config, this._ctrl, this);

        // For theme color set background to null
        const offColor = this._config.getOffColor();
        if (!offColor.isThemeColor()) {
            this._offBackground = new Background([offColor.getBaseColor()]);
        }
        else {
            this._offBackground = null;
        }

        this._error = undefined;

        // try set hass
        this.trySetHassWhereNeeded();

        // custom @property() implementation
        this.requestUpdate('_config', oldConfig);
    }

    /** Will try to set Hass to lightController (will not fail if no lightController exists) */
    private trySetHassWhereNeeded() {
        if (!this.hass)
            return;

        // try to init config, if needed
        this.tryInitializeConfig(this.hass);

        // pass hass instance to Controller
        if (this._ctrl) {
            this._ctrl.hass = this.hass;
        }
    }

    /**
     * Config of the card shown in the HA dialog for adding a card.
     * @param entities IDs of the available entities not used in the dashboard yet.
     * @param entitiesFallback IDs of the available entities already used in the dashboard.
     */
    public static getStubConfig(hass: HomeAssistant, entities: string[], entitiesFallback: string[]): LovelaceCardConfig {
        return CardPicker.getStubConfig(hass, [...entities, ...entitiesFallback]);
    }

    /**
     * Visual editor of the card shown in the HA dialog for editing a card.
     */
    public static getConfigElement(): LovelaceCardEditor {
        return document.createElement(HueLikeLightCardEditor.ElementName) as HueLikeLightCardEditor;
    }

    /**
     * Looks for a `hui-dialog-*` element (e.g. `hui-dialog-edit-card`) among the shadow DOM hosts around the card, at any depth
     * (verified on HA 2026.12.3). Other dialogs and popups (e.g. `browser-mod-popup`) don't count.
     * The `preview` property set by HA can't be used for this - it is also set on a dashboard in the edit mode.
     * @returns whether the card is placed inside of any `hui-dialog-*` dialog of HA.
     */
    private isInsideHuiDialog(): boolean {
        let root = this.getRootNode();
        while (root instanceof ShadowRoot) {
            if (root.host.localName.startsWith('hui-dialog-'))
                return true;

            root = root.host.getRootNode();
        }
        return false;
    }

    /** @returns whether the card is the preview in the visual editor with the settings of the Hue screen open. */
    private isHueScreenEdited(): boolean {
        return EditorState.isHueScreenOpen(this._plainConfig) && this.isInsideHuiDialog();
    }

    // The height of your card. Home Assistant uses this to automatically
    // distribute all cards over the available columns.
    public getCardSize(): number {
        return 3;
    }

    private handleAction(ev: ActionHandlerEvent): void {
        this._actionHandler?.handleCardAction(ev.detail.action);

        // update styles
        this.updateStylesInner();
    }

    // #### UI:

    public static override styles = [
        ViewUtils.ControlStyles,
        ViewUtils.InfoEntityStyles,
        BackgroundTransition.getStyles('ha-card', ViewUtils.getHueVar('box-shadow')),
        css`
    ha-card
    {
        min-height:80px;
        background:${unsafeCSS(ViewUtils.getHueVar('background'))};
        position:relative;
        box-shadow:var(--hue-box-shadow, var(--hue-default-card-box-shadow));
        background-origin: border-box;
        --hue-card-margin: 14px;
    }
    ha-card.${unsafeCSS(ViewUtils.HueBordersClass)}
    {
        border-radius:${Consts.HueBorderRadius}px;
        box-shadow:${unsafeCSS(ViewUtils.getHueVar('box-shadow'))}, ${unsafeCSS(Consts.HueShadow)};
        border:none;
    }
    ha-card.hidden-card
    {
        opacity: 0.5;
    }
    .preview-caption
    {
        margin-bottom: 8px;
        text-align: center;
        font-size: var(--ha-font-size-s, 12px);
        color: ${unsafeCSS(Consts.ThemeSecondaryTextColorVar)};
    }
    ha-card div.main-info
    {
        display: flex;
        justify-content: space-between;
        padding: var(--hue-card-margin);
        padding-bottom: 0;
    }
    ha-card div.tap-area
    {
        flex-grow:1;
        min-width: 0;
        /* height = card(80) - slider(32) - border(2) */
        height: calc(46px - var(--hue-card-margin));
        cursor: pointer;
        display: flex;
        align-items: center;
    }
    ha-icon
    {
        flex-shrink: 0;
        display:inline-block;
        --mdc-icon-size: calc(24px * var(--hue-icon-size, ${Consts.IconSize[KnownIconSize.Original]}));
        width: 70px;
        margin-left: calc(-1* var(--hue-card-margin));
        text-align: center;
        color:${unsafeCSS(ViewUtils.getHueVar('text-color'))};
        transition:${unsafeCSS(Consts.TransitionDefault)};
    }
    .text-area{
        flex-grow: 1;
        min-width: 0;
        line-height:normal;
        color:${unsafeCSS(ViewUtils.getHueVar('text-color'))};
        transition:${unsafeCSS(Consts.TransitionDefault)};
    }
    .text-area.no-switch{
        margin-right:10px;
    }
    .text-area h2
    {
        font-size:18px;
        font-weight:500;
        text-overflow:ellipsis;
        overflow:hidden;
        white-space:nowrap;
        margin: 0;
    }
    .text-area .desc
    {
        font-size:13px;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        overflow: hidden;
    }
    .brightness-slider
    {
        width:100%;
    }
    ha-slider.brightness-slider
    {
        width: calc(100% - 2 * var(--hue-card-margin));
        margin: var(--hue-card-margin);
    }
    /* the switch (24px) is at the top of the row (32px), its center is 4px above the center of the row */
    .info-entity:has(+ ha-switch)
    {
        position: relative;
        top: -4px;
    }
    /* the alert is translucent - without the card, its text would lie on the background of the dashboard */
    ha-card.error-card
    {
        min-height: 0;
        overflow: hidden;
        background: var(--ha-card-background, var(--card-background-color));
        box-shadow: var(--ha-card-box-shadow, none);
    }
    ha-alert{
        display:block;
        overflow:auto;
    }
    `];

    protected override updated(changedProps: PropertyValues): void {
        super.updated(changedProps);

        // nothing to do until the card has its config and hass (#424)
        if (!this._config || !this.hass) {
            return;
        }

        this.setupListeners();
        this.updateStylesInner();

        // only when the themes or the config change - applying the theme reads computed styles. An update from the light
        // controller (e.g. a moving slider) has no 'hass' in changedProps, its missing old value doesn't mean new themes.
        const oldHass = changedProps.get('hass') as HomeAssistant | undefined;
        const themesChanged = changedProps.has('hass') && oldHass?.themes !== this.hass.themes;
        if (themesChanged || changedProps.has('_config')) {
            ThemeHelper.applyTheme(this, this.hass.themes, this._config.theme);

            // also when the same theme stays applied - the detected card background can be different in the new themes
            this.updateStylesInner(true);
        }
    }

    // Can't be named 'updateStyles', because HA searches for that method and calls it instead of applying theme
    private updateStylesInner(forceRefresh = false): void {
        // no config or controller, do nothing
        if (!this._config || !this._ctrl)
            return;

        const card = this.renderRoot.querySelector('ha-card:not(.error-card)') as HTMLElement;

        // Set icon size
        this.style.setProperty(
            '--hue-icon-size',
            this._config.iconSize.toString()
        );

        // Detect theme color if needed
        if (this._offBackground == null) {
            if (this.isConnected) {
                ThemeHelper.detectThemeCardBackground(this, forceRefresh);
            }
            else if (forceRefresh) {
                // no computed styles while disconnected - detected again by connectedCallback
                delete this.dataset.hueBgDetected;
            }
        }

        // Theme colors:
        // BG: --card-background-color
        // FG: --primary-text-color (for off: --secondary-text-color)

        const cardHeight = card && this.isConnected ? this._cardHeight.get(card) : 0;
        const bfg = ViewUtils.calculateBackAndForeground(this._ctrl, this._offBackground);
        const shadow = ViewUtils.calculateDefaultShadow(cardHeight, this._ctrl, this._config.hueStyle.offShadow);

        this._backgroundTransition.update(card, bfg.background, bfg.background?.toString() ?? Consts.ThemeCardBackgroundVar);
        this.style.setProperty(
            '--hue-default-text-color',
            bfg.foreground?.toString() ?? Consts.ThemeSecondaryTextColorVar
        );
        this.style.setProperty(
            '--hue-default-box-shadow',
            shadow
        );

        // colors of the lights for card-mod (e.g. icon background), only while they are on
        if (this._ctrl.isOn() && bfg.background) {
            this.style.setProperty(
                '--hue-light-color',
                bfg.background.getAverageColor().toString()
            );
            this.style.setProperty(
                '--hue-light-gradient',
                bfg.background.toString()
            );
        }
        else {
            this.style.removeProperty('--hue-light-color');
            this.style.removeProperty('--hue-light-gradient');
        }

        // the theme's card shadow under our own
        this.requestThemeShadow(card);
        this.style.setProperty(
            '--hue-default-card-box-shadow',
            ViewUtils.addThemeShadow(shadow, this._themeShadow)
        );
    }

    /**
     * Reads the theme's card shadow (--ha-card-box-shadow) from the card itself and updates the styles when it differs.
     * Computed styles read between the style changes of the cards force a recalculation for each of them, so they are read
     * once in the next frame, still before it is painted.
     */
    private requestThemeShadow(card: HTMLElement | null): void {
        if (!card || !this.isConnected || this._themeShadowFrame != null)
            return;

        this._themeShadowFrame = requestAnimationFrame(() => {
            this._themeShadowFrame = null;
            const themeShadow = getComputedStyle(card).getPropertyValue('--ha-card-box-shadow').trim();
            if (themeShadow !== this._themeShadow) {
                this._themeShadow = themeShadow;
                this.updateStylesInner();
            }
        });
    }

    private onChangeHandler = () => this.onChangeCallback();
    private onChangeCallback() {
        this.requestUpdate();
        this.updateStylesInner();
    }

    protected override render() {
        if (this._error) {
            return this.renderError(this._error.message, this._error.stack);
        }

        // no config, ctrl or hass
        if (!this._config || !this._ctrl || !this._sliderSession || !this._hass) {
            // Hue Screen preview placeholder in editor
            if (this._hass && this.isHueScreenEdited()) {
                return this.renderHueScreenPreview(this._hass, HueScreenPreview.renderPlaceholder());
            }

            return nothing;
        }

        // evaluated with every hass - the card shows up again when the entities appear
        const notFoundIds = [...this._ctrl.getNotFoundEntityIds(), ...this._config.getNotFoundSceneIds(this._hass)];
        if (notFoundIds.length) {
            return this.renderError(localize(this._hass, 'card.entitiesNotFound', '%s', notFoundIds.join(', ')));
        }

        // real Hue Screen preview in editor
        if (this.isHueScreenEdited()) {
            const tag = unsafeStatic(HueScreenPreview.ElementName);
            return this.renderHueScreenPreview(this._hass, staticHtml`<${tag} .params=${this._actionHandler!.hueScreenParams}></${tag}>`);
        }

        // an empty preview would look like an error
        const isHidden = !this._config.isVisible;
        if (isHidden && !this.isInsideHuiDialog())
            return nothing;

        const titleTemplate = this._config.getTitle(this._ctrl);
        const descriptionTemplate = this._ctrl.getDescription(this._config.description);

        const title = titleTemplate.resolveToString(this._hass);
        const description = descriptionTemplate.resolveToString(this._hass);

        const showSwitch = this._config.showSwitch;
        const textClass = { 'text-area': true, 'no-switch': !showSwitch };
        const cardClass = {
            'state-on': this._ctrl.isOn(),
            'state-off': this._ctrl.isOff(),
            'state-unavailable': this._ctrl.isUnavailable(),
            'hidden-card': isHidden,
            [ViewUtils.HueBordersClass]: this._config.hueStyle.borders,
            [ViewUtils.HueControlsClass]: this._config.hueStyle.controls
        };

        return html`${isHidden ? this.renderPreviewCaption(localize(this._hass, 'editor.summary.hidden')) : nothing}
        <ha-card class="${classMap(cardClass)}">
            <div class="main-info">
                <div class="tap-area" @action=${this.handleAction} .actionHandler=${gestureActions(this._config.actions.hasDoubleTap)}>
                <ha-icon icon="${this._config.icon || this._ctrl.getIcon()}"></ha-icon>
                <div class="${classMap(textClass)}">
                        <h2>${title}</h2>
                        <div class="desc">${description}</div>
                    </div>
                </div>
                ${ViewUtils.createInfoEntity(this._hass, this._config.infoEntity, id => this._actionHandler?.showMoreInfo(id))}
                ${showSwitch ? ViewUtils.createSwitch(this._ctrl, this.onChangeHandler, this._config.switchOnScene) : nothing}
            </div>
            ${ViewUtils.createSlider(this._ctrl, this._config, this.onChangeHandler, this._sliderSession)}
        </ha-card>`;
    }

    /** Shown instead of the whole content of the card. */
    private renderError(message: string, stack?: string) {
        return html`<ha-card class="error-card">
            <ha-alert alert-type="error" .title=${message}>${stack ? html`<pre>${stack}</pre>` : nothing}</ha-alert>
        </ha-card>`;
    }

    private renderHueScreenPreview(hass: HomeAssistant, content: unknown) {
        const config = this._config;
        const isOpenedByTap = !!config?.isVisible && [true, false].every(isOn => config.actions.getAction('tap', isOn).action === 'hue-screen');
        const caption = localize(hass, isOpenedByTap ? 'card.hueScreenPreview.tap' : 'card.hueScreenPreview');
        return html`${this.renderPreviewCaption(caption)}${content}`;
    }

    /** Text above the preview in a dialog of HA. */
    private renderPreviewCaption(text: string) {
        return html`<div class="preview-caption">${text}</div>`;
    }

    public override connectedCallback(): void {
        super.connectedCallback();
        // CSS
        this.updateStylesInner();
        // Listeners
        this.setupListeners();
    }

    public override disconnectedCallback(): void {
        this.destroyListeners();
        this._cardHeight.stop();
        this._backgroundTransition.reset();
        if (this._themeShadowFrame != null) {
            cancelAnimationFrame(this._themeShadowFrame);
            this._themeShadowFrame = null;
        }
        super.disconnectedCallback();
    }

    private setupListeners() {
        // a disconnected card can still receive hass updates (and run updated()) - don't re-register after teardown
        if (!this.isConnected)
            return;

        if (!this._ctrlListenerRegistered && this._ctrl) {
            this._ctrlListenerRegistered = true;
            this._ctrl.registerOnPropertyChanged(this._elementId, this.onChangeHandler);
        }

        this._editorUnregister ??= EditorState.onChanged(() => this.requestUpdate());

        // API - the ID belongs to the card on the dashboard; in a HUI dialog (adding or editing a card, ...), the card is only a preview
        if (this._config?.apiId && !this._apiUnregister && !this.isInsideHuiDialog()) {
            this._apiUnregister = HueApiProvider.registerCard(this._config.apiId, this);
        }
    }

    private destroyListeners() {
        this.unregisterCtrlListener();
        this._sliderSession?.stop();
        this._editorUnregister?.();
        this._editorUnregister = undefined;
        // API
        if (this._apiUnregister) {
            this._apiUnregister();
            this._apiUnregister = undefined;
        }
    }

    private unregisterCtrlListener() {
        if (this._ctrl) {
            this._ctrl.unregisterOnPropertyChanged(this._elementId);
            this._ctrlListenerRegistered = false;
        }
    }

    /**
     * @returns Public API object
     */
    public api(): ICardApi {
        return {
            openHueScreen: () => this._actionHandler?.openHueScreen()
        };
    }
}
