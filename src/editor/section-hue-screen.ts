import { CSSResultGroup, nothing, PropertyValues } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { SceneOrder, SceneProvider } from '../types/types-config';
import { EditorColor } from './editor-color';
import { EditorConfig } from './editor-config';
import { EditorExpander } from './editor-expander';
import { EditorFeatures } from './editor-features';
import { EditorHueStyle } from './editor-hue-style';
import { EditorItem } from './editor-item';
import { IItemsChangeEventDetail } from './editor-item-list';
import { EditorSceneList } from './editor-scene-list';
import { EditorSection } from './editor-section';
import { EditorSummary, SummaryPart } from './editor-summary';

type ScenesMode = 'auto' | 'own' | 'none';

type ProvidersName = 'ha' | 'presets' | 'both' | 'presetsFirst';

const Providers: Record<ProvidersName, SceneProvider[]> = {
    ha: [SceneProvider.HaScenes],
    presets: [SceneProvider.ScenePresets],
    both: [SceneProvider.HaScenes, SceneProvider.ScenePresets],
    presetsFirst: [SceneProvider.ScenePresets, SceneProvider.HaScenes]
};
const ProvidersNames = Object.keys(Providers) as ProvidersName[];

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

    /** Own list to return to, as long as the editor is open. */
    private _lastScenes?: unknown[];

    public static getSummary(hass: HomeAssistant, config: EditorConfig): SummaryPart[] {
        const providers = EditorHueScreenSection.getProviders(config);
        const hasPresets = EditorFeatures.hasScenePresets(hass) && providers.includes(SceneProvider.ScenePresets);

        return EditorSummary.create([
            providers.includes(SceneProvider.HaScenes) && EditorHueScreenSection.getScenesSummary(hass, config),
            hasPresets && localize(hass, 'editor.option.sceneProvider.value.presets'),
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

    protected override willUpdate(changedProps: PropertyValues<this>): void {
        if (this.isChangedElsewhere(changedProps, 'scenes')) {
            this._isOwnList = false;
            const oldScenes = changedProps.get('config')?.get('scenes');
            this._lastScenes = oldScenes?.length ? oldScenes : this._lastScenes;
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

    private setProviders(name: ProvidersName): void {
        const providers = Providers[name];
        const isList = providers.length > 1 || Array.isArray(this.config.plain.sceneProvider);
        this.setOption('sceneProvider', name === 'ha' ? undefined : isList ? providers : providers[0]);
    }

    protected override render() {
        return html`
            ${this.renderProviders()}
            ${EditorHueScreenSection.getProviders(this.config).includes(SceneProvider.HaScenes) ? this.renderScenes() : nothing}
            ${this.renderLook()}
        `;
    }

    private renderProviders() {
        const providers = EditorHueScreenSection.getProviders(this.config);
        if (!EditorFeatures.hasScenePresets(this.hass)) {
            if (!providers.includes(SceneProvider.ScenePresets))
                return nothing;

            return this.renderUnavailable('sceneProvider', this.text('editor.option.sceneProvider.unavailable'));
        }

        return this.renderSelect({
            label: this.text('editor.option.sceneProvider'),
            options: ProvidersNames.map(name => ({ value: name, label: this.text(`editor.option.sceneProvider.value.${name}`) })),
            value: ProvidersNames.find(name => Providers[name].join() === providers.join()) ?? 'ha',
            defaultValue: 'ha',
            onChange: value => this.setProviders((value ?? 'ha') as ProvidersName)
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
        label: this.text('editor.option.scenes'),
        options: modes.map(value => ({ value, label: this.text(`editor.option.scenes.value.${value}`) })),
        value: mode,
        onChange: value => this.setScenesMode(value as ScenesMode)
    })}
                <span class="helper">${this.text(isEmpty ? 'editor.option.scenes.empty' : `editor.option.scenes.value.${mode}.helper`)}</span>
            </div>
            ${mode === 'auto' ? this.renderSelect({
        label: this.text('editor.option.sceneOrder'),
        options: Object.values(SceneOrder).map(value => ({ value, label: this.text(`editor.option.sceneOrder.value.${value}`) })),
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

        return EditorExpander.render({
            label: this.text('editor.heading.lookAndLayout'),
            summary: EditorSummary.render(this.hass, summary),
            isOpen: this._isLookOpen,
            content: this.renderLookContent(),
            onToggle: isOpen => this._isLookOpen = isOpen
        });
    }

    private renderLookContent() {
        const hasHueColors = EditorHueStyle.getStyle(this.config, 'hueScreenStyle').colors;
        const themeColor = EditorColor.getThemeColor(this.hass);

        return html`
            ${EditorHueStyle.render(this.hass, this.config, 'hueScreenStyle', config => this.changeConfig(config))}
            ${EditorColor.render(this.hass, {
        label: this.text('editor.option.hueScreenBgColor'),
        default: hasHueColors ? { label: this.text('editor.option.hueScreenBgColor.default'), display_color: Consts.DialogBgColor } : themeColor,
        specials: [themeColor],
        value: this.config.get('hueScreenBgColor'),
        onChange: color => this.setOption('hueScreenBgColor', color)
    })}
            <div class="columns">
                ${this.renderRows('sceneRows', Consts.DefaultSceneRows)}
                ${this.renderRows('lightRows', Consts.DefaultLightRows)}
            </div>
        `;
    }

    private renderRows(option: 'sceneRows' | 'lightRows', defaultRows: number) {
        const rows = Array.from({ length: Consts.MaxTileRows }, (_, i) => i + 1);
        return this.renderSelect({
            label: this.text(`editor.option.${option}`),
            options: rows.map(count => ({ value: String(count), label: count === defaultRows ? this.text('editor.common.defaultValue', String(count)) : String(count) })),
            value: String(this.config.get(option) ?? defaultRows),
            defaultValue: String(defaultRows),
            onChange: value => this.setOption(option, value && Number(value))
        });
    }

    public static override styles: CSSResultGroup = [EditorSection.styles, EditorSummary.Styles];
}
