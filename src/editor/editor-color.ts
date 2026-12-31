import { css, CSSResultGroup, html, nothing, PropertyValues, TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { Color } from '../core/colors/color';
import { ColorExtended } from '../core/colors/color-extended';
import { resolveThemeColor } from '../ha/common/color/compute-color';
import { UiColorExtraOption } from '../ha/data/selector';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { Action1 } from '../types/functions';
import { EditorElement } from './editor-element';
import { isColor } from './option-parsers';

export interface EditorColorField {
    label: string;
    helper?: string;
    value?: string;
    /** The color used when nothing is set. */
    default: Omit<UiColorExtraOption, 'value'>;
    /** Special values of the option. */
    specials: UiColorExtraOption[];
    /** Called with undefined for the default color. */
    onChange: Action1<string | undefined>;
}

/**
 * Field for a color: the special values of the option, named colors, a typed color or any color from the picker of the browser.
 */
@customElement(EditorColor.ElementName)
export class EditorColor extends EditorElement {
    public static readonly ElementName = 'hue-editor-color' + Consts.ElementPostfix;

    private static readonly UnknownColor = '#888888';

    @property({ attribute: false })
    public field: EditorColorField;

    @state()
    private _isRefused = false;

    public static render(hass: HomeAssistant, field: EditorColorField): TemplateResult {
        const tag = unsafeStatic(EditorColor.ElementName);
        return staticHtml`<${tag} .hass=${hass} .field=${field}></${tag}>`;
    }

    public static getThemeColor(hass: HomeAssistant): UiColorExtraOption {
        return { value: ColorExtended.ThemeColor, label: localize(hass, 'editor.color.theme'), display_color: 'var(--card-background-color)' };
    }

    public static getWarmColor(hass: HomeAssistant): UiColorExtraOption {
        return { value: 'warm', label: localize(hass, 'editor.color.warm'), display_color: Consts.WarmColor };
    }

    public static getColdColor(hass: HomeAssistant): UiColorExtraOption {
        return { value: 'cold', label: localize(hass, 'editor.color.cold'), display_color: Consts.ColdColor };
    }

    protected override willUpdate(changedProps: PropertyValues<this>): void {
        const oldField = changedProps.get('field');
        if (oldField && oldField.default.label !== this.field.default.label) {
            this.resetField(this.field.label); // the field of HA would still show the old name of the default color
        }
    }

    private setColor(value: unknown): void {
        this._isRefused = false;

        let color = typeof value === 'string' ? value.trim() : undefined;
        if (color && !this.isSpecial(color)) {
            // names from the list are colors of the theme, most of them are not known to the card
            color = resolveThemeColor(color);
            if (!isColor(color)) {
                this._isRefused = true;
                this.resetField(this.field.label);
                return;
            }
        }
        this.field.onChange(color || undefined);
    }

    private isSpecial(color: string): boolean {
        return this.field.specials.some(s => s.value === color);
    }

    /** The picker of the browser knows only #rrggbb. */
    private getPickerColor(): string {
        const { value, specials } = this.field;
        const special = value ? specials.find(s => s.value === value) : this.field.default;
        const shown = special ? special.display_color ?? '' : value!;
        const variable = /^var\((--[\w-]+)/.exec(shown);
        try {
            const color = new Color(variable ? getComputedStyle(this).getPropertyValue(variable[1]).trim() : shown);
            return '#' + [color.getRed(), color.getGreen(), color.getBlue()].map(c => c.toString(16).padStart(2, '0')).join('');
        }
        catch {
            return EditorColor.UnknownColor;
        }
    }

    protected override render() {
        const { label, helper, value, specials } = this.field;
        const defaultValue = 'default';
        const anyColor = this.text('editor.color.any');

        return html`
            <div class="color">
                ${this.renderField({
        label,
        helper,
        selector: { ui_color: { default_color: defaultValue, extra_options: [{ ...this.field.default, value: defaultValue }, ...specials] } },
        value,
        onChange: newValue => this.setColor(newValue)
    })}
                <label class="picker" title=${anyColor}>
                    <ha-icon icon="mdi:eyedropper-variant"></ha-icon>
                    <input type="color" aria-label="${label}: ${anyColor}" .value=${this.getPickerColor()} @change=${(ev: Event) => this.setColor((ev.target as HTMLInputElement).value)}>
                </label>
            </div>
            ${this._isRefused ? html`<span class="helper warning">${this.text('editor.color.refused')}</span>` : nothing}
        `;
    }

    public static override styles: CSSResultGroup = [EditorElement.styles, css`
        .color {
            display: flex;
            align-items: flex-start;
            gap: 4px;
        }
        ha-selector {
            flex: 1;
        }
        .picker {
            position: relative;
            display: grid;
            place-items: center;
            width: 32px;
            height: 56px;
            color: var(--secondary-text-color);
            --mdc-icon-size: 20px;
        }
        .picker input {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            opacity: 0;
            cursor: pointer;
        }
        .picker:focus-within {
            outline: 2px solid var(--primary-color);
            border-radius: 4px;
        }
    `];
}
