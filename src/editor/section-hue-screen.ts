import { css, CSSResultGroup, nothing, PropertyValues } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { ActionHandler } from '../core/action-handler';
import { AreaLightController } from '../core/area-light-controller';
import { ConsoleLogger } from '../core/console-logger';
import { HueDialog } from '../controls/dialog';
import { HASSDomEvent } from '../ha/common/dom/fire_event';
import { HomeAssistant } from '../ha/types';
import { HueLikeLightCard } from '../hue-like-light-card';
import { localize } from '../localize/localize';
import { HueLikeLightCardConfig } from '../types/config';
import { Consts } from '../types/consts';
import { HueLikeLightCardConfigInterface, SceneOrder, SceneProvider } from '../types/types-config';
import { EditorColor } from './editor-color';
import { EditorConfig } from './editor-config';
import { LocalizeKey } from './editor-element';
import { EditorFeatures } from './editor-features';
import { EditorHueStyle } from './editor-hue-style';
import { EditorItem } from './editor-item';
import { IItemsChangeEventDetail } from './editor-item-list';
import { EditorSceneList } from './editor-scene-list';
import { EditorSection } from './editor-section';
import { EditorSummary, SummaryPart } from './editor-summary';

const log = new ConsoleLogger('EditorHueScreenSection');

type ScenesMode = 'auto' | 'own' | 'none';

const Providers: Record<string, SceneProvider[]> = {
    ha: [SceneProvider.HaScenes],
    presets: [SceneProvider.ScenePresets],
    both: [SceneProvider.HaScenes, SceneProvider.ScenePresets],
    presetsFirst: [SceneProvider.ScenePresets, SceneProvider.HaScenes]
};

/**
 * Scenes and look of the Hue Screen.
 */
@customElement(EditorHueScreenSection.ElementName)
export class EditorHueScreenSection extends EditorSection {
    public static readonly ElementName = 'hue-editor-hue-screen' + Consts.ElementPostfix;

    /** Own list was chosen, but it is still empty. */
    @state()
    private _isOwnList = false;

    @state()
    private _isLookOpen = false;

    @state()
    private _hasOpenFailed = false;

    /** Own list to return to, as long as the editor is open. */
    private _lastScenes?: unknown[];

    /** Lights of the opened Hue Screen. */
    private _ctrl?: AreaLightController;

    public static getSummary(hass: HomeAssistant, config: EditorConfig): SummaryPart[] {
        const providers = EditorHueScreenSection.getProviders(config);
        const hasPresets = EditorFeatures.hasScenePresets(hass) && providers.includes(SceneProvider.ScenePresets);

        return EditorSummary.create([
            providers.includes(SceneProvider.HaScenes) && EditorHueScreenSection.getScenesSummary(hass, config),
            hasPresets && localize(hass, 'editor.sceneProvider.presets'),
            ...EditorHueScreenSection.getLookSummary(hass, config)
        ]);
    }

    private static getScenesSummary(hass: HomeAssistant, config: EditorConfig): string {
        const scenes = config.get('scenes');
        if (!scenes) {
            const order = config.get('sceneOrder');
            return localize(hass, order && order !== SceneOrder.Default ? `editor.summary.scenes.${order}` : 'editor.summary.scenes.auto');
        }

        const items = scenes.map(scene => EditorItem.parse(scene, EditorSceneList.Domains)).filter(item => item != null);
        return items.length
            ? localize(hass, 'editor.summary.scenes', '%s', EditorSummary.getItemNames(hass, items))
            : localize(hass, 'editor.summary.scenes.none');
    }

    private static getLookSummary(hass: HomeAssistant, config: EditorConfig): (SummaryPart | false | undefined)[] {
        const background = config.get('hueScreenBgColor');
        const sceneRows = config.get('sceneRows');
        const lightRows = config.get('lightRows');
        return [
            EditorHueStyle.getSummary(hass, config, 'hueScreenStyle'),
            background && EditorSummary.createColor(hass, 'editor.summary.background', background),
            !!sceneRows && sceneRows !== Consts.DefaultSceneRows && localize(hass, 'editor.summary.sceneRows', '%s', String(sceneRows)),
            !!lightRows && lightRows !== Consts.DefaultLightRows && localize(hass, 'editor.summary.lightRows', '%s', String(lightRows))
        ];
    }

    private static getProviders(config: EditorConfig): string[] {
        return config.get('sceneProvider') ?? Providers.ha;
    }

    public override connectedCallback(): void {
        super.connectedCallback();
        window.addEventListener('dialog-closed', this._onDialogClosed);
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        window.removeEventListener('dialog-closed', this._onDialogClosed);
        this._ctrl = undefined;
    }

    private readonly _onDialogClosed = (ev: Event) => {
        if ((ev as HASSDomEvent<{ dialog: string }>).detail.dialog === HueDialog.ElementName) {
            this._ctrl = undefined;
        }
    };

    protected override willUpdate(changedProps: PropertyValues<this>): void {
        if (this.isChangedElsewhere(changedProps, 'scenes')) {
            this._isOwnList = false;
            const oldScenes = changedProps.get('config')?.get('scenes');
            this._lastScenes = oldScenes?.length ? oldScenes : this._lastScenes;
        }
        if (changedProps.has('config')) {
            this._hasOpenFailed = false;
        }
        if (this._ctrl) {
            this._ctrl.hass = this.hass;
        }
    }

    private getScenesMode(): ScenesMode {
        const scenes = this.config.get('scenes');
        if (scenes)
            return scenes.length ? 'own' : 'none';

        return this._isOwnList ? 'own' : 'auto';
    }

    private setScenesMode(mode: ScenesMode): void {
        const scenes = this.config.get('scenes');
        if (scenes?.length) {
            this._lastScenes = scenes;
        }
        this._isOwnList = mode === 'own';
        this.setOption('scenes', mode === 'none' ? [] : mode === 'own' ? this._lastScenes : undefined);
    }

    private setScenes(scenes: unknown[]): void {
        // an empty list would mean no scenes
        this._isOwnList = true;
        this._lastScenes = undefined;
        this.setOption('scenes', scenes.length ? scenes : undefined);
    }

    private setProviders(key: string): void {
        const providers = Providers[key];
        const isList = providers.length > 1 || Array.isArray(this.config.plain.sceneProvider);
        this.setOption('sceneProvider', key === 'ha' ? undefined : isList ? providers : providers[0]);
    }

    /** Opens the real Hue Screen with the edited config over the editor. */
    private async openHueScreen(): Promise<void> {
        this._hasOpenFailed = false;
        try {
            const config = new HueLikeLightCardConfig(this.config.plain as unknown as HueLikeLightCardConfigInterface);
            await config.init(this.hass);

            this._ctrl = new AreaLightController(this.hass, config.getEntities().getIdList(), config.getDefaultColor(), config.groupEntity, config.getOriginalEntityIds());
            this._ctrl.hass = this.hass;
            // the card is used there only as the element that sends the events
            new ActionHandler(config, this._ctrl, this as unknown as HueLikeLightCard).openHueScreen();
        }
        catch (error) {
            log.error('The Hue Screen can\'t be opened from the editor.', error);
            this._hasOpenFailed = true; // the preview shows the error
        }
    }

    protected override render() {
        return html`
            <div>
                <ha-button appearance="filled" @click=${this.openHueScreen}>
                    <ha-icon slot="start" icon="mdi:open-in-new"></ha-icon>${this.text('editor.openHueScreen')}
                </ha-button>
            </div>
            ${this._hasOpenFailed ? this.renderNotice(this.text('editor.openHueScreen.failed')) : nothing}
            ${this.renderProviders()}
            ${EditorHueScreenSection.getProviders(this.config).includes(SceneProvider.HaScenes) ? this.renderScenes() : nothing}
            ${this.renderLook()}
        `;
    }

    private renderProviders() {
        const providers = EditorHueScreenSection.getProviders(this.config);
        if (!EditorFeatures.hasScenePresets(this.hass)) {
            return providers.includes(SceneProvider.ScenePresets)
                ? this.renderUnavailable('sceneProvider', this.text('editor.sceneProvider.unavailable'))
                : nothing;
        }

        return this.renderSelect({
            label: this.text('editor.sceneProvider'),
            options: Object.keys(Providers).map(key => ({ value: key, label: this.text(`editor.sceneProvider.${key}` as LocalizeKey) })),
            value: Object.keys(Providers).find(key => Providers[key].join() === providers.join()) ?? 'ha',
            defaultValue: 'ha',
            onChange: value => this.setProviders(value ?? 'ha')
        });
    }

    private renderScenes() {
        const mode = this.getScenesMode();
        const isEmpty = mode === 'own' && !this.config.get('scenes');
        const modes: ScenesMode[] = ['auto', 'own', 'none'];
        const listTag = unsafeStatic(EditorSceneList.ElementName);

        return html`
            <div>
                ${this.renderChoice({
        label: this.text('editor.scenes'),
        options: modes.map(value => ({ value, label: this.text(`editor.scenes.${value}`) })),
        value: mode,
        onChange: value => this.setScenesMode(value as ScenesMode)
    })}
                <span class="helper">${this.text(isEmpty ? 'editor.scenes.own.empty' : `editor.scenes.${mode}.helper`)}</span>
            </div>
            ${mode === 'auto' ? this.renderSelect({
        label: this.text('editor.sceneOrder'),
        options: Object.values(SceneOrder).map(value => ({ value, label: this.text(`editor.sceneOrder.${value}`) })),
        value: this.config.get('sceneOrder') || SceneOrder.Default,
        defaultValue: SceneOrder.Default,
        onChange: value => this.setOption('sceneOrder', value)
    }) : nothing}
            ${mode === 'own' ? html`<${listTag}
                .hass=${this.hass}
                .items=${this.config.get('scenes') ?? []}
                @items-change=${(ev: CustomEvent<IItemsChangeEventDetail>) => this.setScenes(ev.detail.items)}
            ></${listTag}>` : nothing}
        `;
    }

    private renderLook() {
        const summary = EditorSummary.create(EditorHueScreenSection.getLookSummary(this.hass, this.config));

        return html`
            <button class="expander" aria-expanded=${this._isLookOpen} @click=${() => this._isLookOpen = !this._isLookOpen}>
                <ha-icon icon="mdi:chevron-double-down"></ha-icon>
                <span>${this.text('editor.lookAndLayout')}</span>
                ${this._isLookOpen ? nothing : html`<span class="helper">${EditorSummary.render(this.hass, summary)}</span>`}
            </button>
            ${this._isLookOpen ? this.renderLookContent() : nothing}
        `;
    }

    private renderLookContent() {
        const hasHueColors = EditorHueStyle.getStyle(this.config, 'hueScreenStyle').colors;
        const themeColor = EditorColor.getThemeColor(this.hass);

        return html`<div class="look">
            ${EditorHueStyle.render(this.hass, this.config, 'hueScreenStyle', config => this.changeConfig(config))}
            ${EditorColor.render(this.hass, {
        label: this.text('editor.hueScreenBgColor'),
        default: hasHueColors ? { label: this.text('editor.hueScreenBgColor.default'), display_color: Consts.DialogBgColor } : themeColor,
        specials: [themeColor],
        value: this.config.get('hueScreenBgColor'),
        onChange: color => this.setOption('hueScreenBgColor', color)
    })}
            <div class="columns">
                ${this.renderRows('sceneRows', Consts.DefaultSceneRows)}
                ${this.renderRows('lightRows', Consts.DefaultLightRows)}
            </div>
        </div>`;
    }

    private renderRows(option: 'sceneRows' | 'lightRows', defaultRows: number) {
        const rows = Array.from({ length: Consts.MaxTileRows }, (_, i) => i + 1);
        return this.renderSelect({
            label: this.text(`editor.${option}`),
            options: rows.map(count => ({ value: String(count), label: count === defaultRows ? this.text('editor.defaultValue', String(count)) : String(count) })),
            value: String(this.config.get(option) ?? defaultRows),
            defaultValue: String(defaultRows),
            onChange: value => this.setOption(option, value && Number(value))
        });
    }

    public static override styles: CSSResultGroup = [EditorSection.styles, EditorSummary.Styles, css`
        ha-button ha-icon {
            --mdc-icon-size: 18px;
        }
        .expander {
            display: flex;
            align-items: center;
            gap: 8px;
            min-height: 36px;
            padding: 0;
            border: none;
            background: none;
            color: inherit;
            font: inherit;
            font-weight: var(--ha-font-weight-medium, 500);
            text-align: start;
            cursor: pointer;
        }
        .expander > span:first-of-type {
            white-space: nowrap;
        }
        .expander .helper {
            font-weight: var(--ha-font-weight-normal, 400);
        }
        .expander ha-icon {
            transition: transform 0.3s;
        }
        .expander[aria-expanded=true] ha-icon {
            transform: rotate(180deg);
        }
        .look {
            display: grid;
            gap: 8px;
            padding: 8px;
            border-radius: 8px;
            background: var(--secondary-background-color);
        }
    `];
}
