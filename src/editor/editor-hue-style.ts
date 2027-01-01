import { html, nothing, PropertyValues, TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { join } from 'lit-html/directives/join.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { Action1 } from '../types/functions';
import { HueStyle, HueStyleParts } from '../types/hue-style';
import { HueStylePart, HueStyleValue } from '../types/types-config';
import { CardOption, EditorConfig } from './editor-config';
import { EditorSection, IEditorChangeEventDetail } from './editor-section';

type HueStyleMode = 'same' | 'hue' | 'theme' | 'custom';

/**
 * Field for the `hueStyle` and `hueScreenStyle` options.
 */
@customElement(EditorHueStyle.ElementName)
export class EditorHueStyle extends EditorSection {
    public static readonly ElementName = 'hue-editor-hue-style' + Consts.ElementPostfix;

    @property()
    public option: 'hueStyle' | 'hueScreenStyle' = 'hueStyle';

    /** The custom style was chosen, but it can still have all parts on or off. */
    @state()
    private _isCustom = false;

    public static render(hass: HomeAssistant, config: EditorConfig, option: 'hueStyle' | 'hueScreenStyle', onChange: Action1<LovelaceCardConfig>): TemplateResult {
        const tag = unsafeStatic(EditorHueStyle.ElementName);
        return staticHtml`<${tag}
            .hass=${hass}
            .config=${config}
            .option=${option}
            @editor-change=${(ev: CustomEvent<IEditorChangeEventDetail>) => onChange(ev.detail.config)}
        ></${tag}>`;
    }

    /**
     * @returns the style that the card uses, also by the deprecated options.
     */
    public static getStyle(config: EditorConfig, option: 'hueStyle' | 'hueScreenStyle'): HueStyle {
        const cardStyle = config.resolveOnce('hueStyle', () => HueStyle.forCard({
            hueStyle: config.get('hueStyle'),
            hueBorders: config.get('hueBorders'),
            offShadow: config.get('offShadow')
        }));
        return option === 'hueStyle' ? cardStyle : HueStyle.forHueScreen({ hueScreenStyle: config.get('hueScreenStyle') }, cardStyle);
    }

    public static getSummary(hass: HomeAssistant, config: EditorConfig, option: 'hueStyle' | 'hueScreenStyle'): string {
        const mode = EditorHueStyle.getMode(config, option);
        if (mode !== 'custom')
            return localize(hass, `editor.summary.hueStyle.${mode}`);

        const style = EditorHueStyle.getStyle(config, option);
        const themeParts = HueStyleParts.filter(part => !style[part]).map(part => localize(hass, `editor.summary.hueStyle.${part}`));
        return localize(hass, 'editor.summary.hueStyle.custom', '%s', themeParts.join(', '));
    }

    private static getMode(config: EditorConfig, option: 'hueStyle' | 'hueScreenStyle'): HueStyleMode {
        if (option === 'hueScreenStyle' && config.get(option) === undefined)
            return 'same';

        const style = EditorHueStyle.getStyle(config, option);
        const count = HueStyleParts.filter(part => style[part]).length;
        return count === HueStyleParts.length ? 'hue' : count === 0 ? 'theme' : 'custom';
    }

    protected override willUpdate(changedProps: PropertyValues<this>): void {
        if (this.isChangedElsewhere(changedProps, this.option)) {
            this._isCustom = false;
        }
    }

    private setMode(mode: HueStyleMode): void {
        this._isCustom = mode === 'custom';
        if (mode === 'custom')
            return; // nothing is written until a part is switched

        this.setStyle(mode === 'same' ? undefined : mode === 'hue');
    }

    private setPart(part: HueStylePart, isOn: boolean): void {
        this._isCustom = true;

        const style = EditorHueStyle.getStyle(this.config, this.option);
        const parts = HueStyleParts.filter(p => p === part ? isOn : style[p]);
        if (parts.length === 0 || parts.length === HueStyleParts.length) {
            this.setStyle(parts.length > 0);
        }
        else if (Array.isArray(this.config.get(this.option))) {
            this.setStyle(parts);
        }
        else {
            this.setStyle(Object.fromEntries(HueStyleParts.filter(p => !parts.includes(p)).map(p => [p, false])));
        }
    }

    private setStyle(value: HueStyleValue | undefined): void {
        const isCard = this.option === 'hueStyle';
        const deprecated: CardOption[] = isCard ? ['hueBorders', 'offShadow'] : [];
        // the Hue Screen without its own style has the one of the card, so there the default has to be written
        this.changeConfig(this.config.with(this.option, isCard && value === true ? undefined : value, deprecated));
    }

    protected override render() {
        const mode = this._isCustom ? 'custom' : EditorHueStyle.getMode(this.config, this.option);
        const style = EditorHueStyle.getStyle(this.config, this.option);
        const modes: HueStyleMode[] = this.option === 'hueStyle' ? ['hue', 'theme', 'custom'] : ['same', 'hue', 'theme', 'custom'];

        return html`
            ${this.renderChoice({
        label: this.text(`editor.option.${this.option}`),
        options: modes.map(value => ({ value, label: this.text(`editor.option.hueStyle.value.${value}`) })),
        value: mode,
        onChange: value => this.setMode(value as HueStyleMode)
    })}
            ${mode === 'custom' ? html`<div class="group"><div class="columns toggles">
                ${HueStyleParts.map(part => this.renderToggle({
        label: this.text(`editor.hueStylePart.${part}`),
        helper: this.renderPartHelper(part),
        checked: style[part],
        onChange: isOn => this.setPart(part, isOn)
    }))}
            </div></div>` : nothing}
        `;
    }

    private renderPartHelper(part: HueStylePart) {
        return part === 'colors' ? this.renderColorsHelper() : this.text(`editor.hueStylePart.${part}.helper`);
    }

    /** What the colors are used for, the places with their own color are crossed out. */
    private renderColorsHelper() {
        const isCard = this.option === 'hueStyle';
        const isHueScreen = !isCard || this.config.get('hueScreenStyle') === undefined;

        const places = [{ text: this.text('editor.hueStylePart.colors.lightsOff'), isOverridden: !!this.config.get('offColor') }];
        if (isHueScreen) {
            places.push(
                { text: this.text('editor.hueStylePart.colors.background'), isOverridden: !!this.config.get('hueScreenBgColor') },
                { text: this.text('editor.hueStylePart.colors.tiles'), isOverridden: false }
            );
        }

        const texts = places.map(({ text, isOverridden }) => isOverridden ? html`<s>${text}</s>` : text);
        const [before, after] = this.text('editor.hueStylePart.colors.helper').split('%s');
        return html`${before}${join(texts, ', ')}${after}`;
    }
}
