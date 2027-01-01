import { css, CSSResultGroup, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { EditorColor } from './editor-color';
import { EditorConfig } from './editor-config';
import { EditorHueStyle } from './editor-hue-style';
import { EditorSection } from './editor-section';
import { EditorSummary, SummaryPart } from './editor-summary';

/**
 * Look of the card.
 */
@customElement(EditorStyleSection.ElementName)
export class EditorStyleSection extends EditorSection {
    public static readonly ElementName = 'hue-editor-style' + Consts.ElementPostfix;

    public static getSummary(hass: HomeAssistant, config: EditorConfig): SummaryPart[] {
        const offColor = config.get('offColor');
        const defaultColor = config.get('defaultColor');
        const theme = config.get('theme');

        return EditorSummary.create([
            EditorHueStyle.getSummary(hass, config, 'hueStyle'),
            offColor && EditorSummary.createColor(hass, 'editor.option.offColor', offColor),
            defaultColor && defaultColor !== Consts.DefaultColor && EditorSummary.createColor(hass, 'editor.option.defaultColor', defaultColor),
            theme && theme !== Consts.ThemeDefault && localize(hass, 'editor.summary.theme', '%s', theme)
        ]);
    }

    protected override render() {
        const hasHueColors = EditorHueStyle.getStyle(this.config, 'hueStyle').colors;
        const defaultColor = this.config.get('defaultColor');
        const themeColor = EditorColor.getThemeColor(this.hass);

        return html`
            ${EditorHueStyle.render(this.hass, this.config, 'hueStyle', config => this.changeConfig(config))}
            <div class="columns colors">
                ${EditorColor.render(this.hass, {
        label: this.text('editor.option.offColor'),
        helper: this.text('editor.option.offColor.helper'),
        default: hasHueColors ? { label: this.text('editor.option.offColor.default'), display_color: Consts.OffColor } : themeColor,
        specials: [themeColor],
        value: this.config.get('offColor'),
        onChange: color => this.setOption('offColor', color)
    })}
                ${EditorColor.render(this.hass, {
        label: this.text('editor.option.defaultColor'),
        helper: this.text('editor.option.defaultColor.helper'),
        default: EditorColor.getWarmColor(this.hass),
        specials: [EditorColor.getColdColor(this.hass)],
        value: defaultColor === Consts.DefaultColor ? undefined : defaultColor,
        onChange: color => this.setOption('defaultColor', color)
    })}
            </div>
            ${this.renderTheme()}
        `;
    }

    private renderTheme() {
        const theme = this.config.get('theme') || Consts.ThemeDefault;
        const themes = new Set([...Object.keys(this.hass.themes?.themes ?? {}).sort(), theme]);
        themes.delete(Consts.ThemeDefault);

        return this.renderSelect({
            label: this.text('editor.option.theme'),
            helper: this.text('editor.option.theme.helper'),
            options: [
                { value: Consts.ThemeDefault, label: this.text('editor.option.theme.value.default') },
                ...[...themes].map(name => ({ value: name, label: name }))
            ],
            value: theme,
            defaultValue: Consts.ThemeDefault,
            onChange: value => this.setOption('theme', value)
        });
    }

    public static override styles: CSSResultGroup = [EditorSection.styles, css`
        /* the color and the button leave too little space for the texts */
        @container (max-width: 450px) {
            .colors {
                grid-template-columns: minmax(0, 1fr);
            }
        }
    `];
}
