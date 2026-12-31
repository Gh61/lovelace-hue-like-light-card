import { css, CSSResultGroup, html, LitElement, nothing, TemplateResult } from 'lit';
import { classMap } from 'lit-html/directives/class-map.js';
import { property, state } from 'lit/decorators.js';
import { keyed } from '../directives/keyed';
import { Selector } from '../ha/data/selector';
import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Action, Action1 } from '../types/functions';
import { CardOption, EditorConfig } from './editor-config';
import { ParsedOptions } from './option-parsers';

export type LocalizeKey = Parameters<typeof localize>[1];

export interface IEditorChangeEventDetail {
    /** The new config of the card. */
    config: LovelaceCardConfig;
}

/** Options with true / false. */
type BooleanOption = { [K in CardOption]: ParsedOptions[K] extends boolean ? K : never }[CardOption];

/** Input of Home Assistant for one value. */
export interface EditorField {
    selector: Selector;
    label?: string;
    helper?: string;
    placeholder?: string;
    /** Undefined when there is no value. */
    value: unknown;
    disabled?: boolean;
    context?: Record<string, unknown>;
    /** Called with undefined, when the value was cleared. */
    onChange: Action1<unknown>;
}

export interface EditorToggle {
    label: string;
    helper?: string;
    checked: boolean;
    disabled?: boolean;
    /** The label is right behind the switch, more toggles fit in one row. */
    isInline?: boolean;
    onChange: Action1<boolean>;
}

export interface EditorChoice {
    label: string;
    options: { value: string, label: string }[];
    value: string;
    onChange: Action1<string>;
}

/**
 * Content of one section of the visual editor. Never changes the config itself, a new one is sent by the `editor-change` event.
 */
export abstract class EditorSection extends LitElement {
    @property({ attribute: false })
    public hass: HomeAssistant;

    @property({ attribute: false })
    public config: EditorConfig;

    /** How many times was the field with the label reset. */
    @state()
    private _fieldResets: Readonly<Record<string, number>> = {};

    protected text(key: LocalizeKey, replacement = ''): string {
        return localize(this.hass, key, '%s', replacement);
    }

    protected changeConfig(config: LovelaceCardConfig): void {
        this.dispatchEvent(new CustomEvent<IEditorChangeEventDetail>('editor-change', { detail: { config } }));
    }

    /**
     * @param value New value of the option, undefined removes it.
     */
    protected setOption(option: CardOption, value: unknown): void {
        this.changeConfig(this.config.with(option, value));
    }

    /**
     * Shows the value from the config again. Inputs of Home Assistant keep what the user entered, even when it wasn't accepted
     * and the value from the config is still the same.
     */
    protected resetField(label: string): void {
        this._fieldResets = { ...this._fieldResets, [label]: (this._fieldResets[label] ?? 0) + 1 };
    }

    //#region Controls

    protected renderField(field: EditorField): TemplateResult {
        const onValueChanged = (ev: CustomEvent<{ value: unknown }>) => {
            ev.stopPropagation();
            const value = ev.detail.value;
            field.onChange(value === '' || value === null ? undefined : value);
        };

        return html`${keyed(this._fieldResets[field.label ?? ''], html`<ha-selector
            .hass=${this.hass}
            .selector=${field.selector}
            .label=${field.label}
            .helper=${field.helper}
            .placeholder=${field.placeholder}
            .value=${field.value}
            .disabled=${!!field.disabled}
            .required=${false}
            .context=${field.context}
            @value-changed=${onValueChanged}
        ></ha-selector>`)}`;
    }

    /** Input for an option whose value is written as it is. */
    protected renderOption(option: CardOption, label: string, selector: Selector, field: Partial<EditorField> = {}): TemplateResult {
        return this.renderField({
            label,
            selector,
            value: this.config.get(option),
            onChange: value => this.setOption(option, value),
            ...field
        });
    }

    protected renderToggle(toggle: EditorToggle): TemplateResult {
        const onChange = (ev: Event) => {
            ev.stopPropagation();
            toggle.onChange((ev.currentTarget as HTMLInputElement).checked);
        };

        return html`<ha-switch
            class=${classMap({ 'inline': !!toggle.isInline })}
            .checked=${toggle.checked}
            .disabled=${!!toggle.disabled}
            @change=${onChange}
        >${toggle.label}${toggle.helper ? html`<span class="helper">${toggle.helper}</span>` : nothing}</ha-switch>`;
    }

    /** Toggle for an option with true / false, the default isn't written to the config. */
    protected renderOptionToggle(option: BooleanOption, label: string, defaultValue: boolean, toggle: Partial<EditorToggle> = {}): TemplateResult {
        return this.renderToggle({
            label,
            checked: this.config.get(option) ?? defaultValue,
            onChange: checked => this.setOption(option, checked === defaultValue ? undefined : checked),
            ...toggle
        });
    }

    /** Choice from a few values in one row. */
    protected renderChoice(choice: EditorChoice): TemplateResult {
        return this.renderField({
            label: choice.label,
            selector: { button_toggle: { options: choice.options } },
            value: choice.value,
            onChange: value => choice.onChange(value as string)
        });
    }

    protected renderNotice(message: string, actionText?: string, onAction?: Action): TemplateResult {
        return html`<ha-alert alert-type="warning">
            ${message}
            ${onAction ? html`<ha-button slot="action" appearance="plain" @click=${onAction}>${actionText}</ha-button>` : nothing}
        </ha-alert>`;
    }

    /** Notice about an option set to something that isn't available on this page. */
    protected renderUnavailable(option: CardOption, message: string): TemplateResult {
        return this.renderNotice(message, this.text('editor.remove'), () => this.setOption(option, undefined));
    }

    //#endregion

    public static override styles: CSSResultGroup = css`
        :host {
            display: grid;
            gap: 8px;
            container-type: inline-size;
            font-size: var(--ha-font-size-m, 14px);
        }
        :host > * {
            min-width: 0;
        }
        ha-selector {
            display: block;
            min-width: 0;
        }
        .columns {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px 10px;
            align-items: start;
        }
        @container (max-width: 340px) {
            .columns {
                grid-template-columns: minmax(0, 1fr);
            }
        }
        .toggles {
            display: flex;
            flex-wrap: wrap;
            gap: 4px 20px;
        }
        .helper {
            display: block;
            font-size: var(--ha-font-size-s, 12px);
            line-height: 1.35;
            color: var(--secondary-text-color);
        }
        ha-switch {
            --ha-switch-size: 20px;
            --ha-switch-thumb-size: 14px;
            --ha-switch-width: 36px;
            --ha-switch-min-touch-size: 28px;
            display: flex;
            min-height: 28px;
            line-height: 1.35;
        }
        ha-switch::part(base) {
            flex: 1;
            flex-direction: row-reverse;
            justify-content: space-between;
            height: auto;
        }
        ha-switch::part(label) {
            line-height: inherit;
            margin-inline-start: 0;
            margin-inline-end: 8px;
        }
        ha-switch.inline::part(base) {
            flex-direction: row;
        }
        ha-switch.inline::part(label) {
            margin-inline-start: 8px;
            margin-inline-end: 0;
        }
    `;
}
