import { css, CSSResultGroup, html, LitElement, nothing, TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { keyed } from '../directives/keyed';
import { Selector } from '../ha/data/selector';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Action, Action1 } from '../types/functions';

const RepositoryUrl = 'https://github.com/Gh61/lovelace-hue-like-light-card';

export type LocalizeKey = Parameters<typeof localize>[1];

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
    helper?: string | TemplateResult;
    checked: boolean;
    disabled?: boolean;
    /** Full description for a short label. */
    title?: string;
    onChange: Action1<boolean>;
}

export interface EditorChoice {
    label: string;
    options: { value: string, label: string }[];
    value: string;
    onChange: Action1<string>;
}

/** Choice from a longer list. */
export interface EditorSelect {
    label: string;
    helper?: string;
    options: { value: string, label: string }[];
    value: string;
    defaultValue: string;
    /** Called with undefined for the default value. */
    onChange: Action1<string | undefined>;
}

/** Switch that hides something on the card, next to the field with its value. */
export interface EditorShowSwitch {
    title: string;
    checked: boolean;
    onChange: Action;
}

/** Any value written as YAML. */
export interface EditorYaml {
    label: string;
    helper?: string;
    value: unknown;
    /** Called with undefined, when the text was cleared. */
    onChange: Action1<unknown>;
}

/**
 * Base of the elements of the visual editor with the controls they have in common.
 */
export abstract class EditorElement extends LitElement {
    @property({ attribute: false })
    public hass: HomeAssistant;

    /** How many times was the field with the label reset. */
    @state()
    private _fieldResets: Readonly<Record<string, number>> = {};

    protected text(key: LocalizeKey, replacement = ''): string {
        return localize(this.hass, key, '%s', replacement);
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

        // the entity picker has its label above, the other fields inside
        const isEntity = 'entity' in field.selector;
        const selector = keyed(this._fieldResets[field.label ?? ''], html`<ha-selector
            .hass=${this.hass}
            .selector=${field.selector}
            .label=${isEntity ? undefined : field.label}
            .helper=${field.helper}
            .placeholder=${isEntity ? field.label : field.placeholder}
            .value=${field.value}
            .disabled=${!!field.disabled}
            .required=${false}
            .context=${field.context}
            @value-changed=${onValueChanged}
        ></ha-selector>`);

        return isEntity
            ? html`<div>${field.value ? html`<div class="entity-label">${field.label}</div>` : nothing}${selector}</div>`
            : html`${selector}`;
    }

    protected renderToggle(toggle: EditorToggle): TemplateResult {
        const onChange = (ev: Event) => {
            ev.stopPropagation();
            toggle.onChange((ev.currentTarget as HTMLInputElement).checked);
        };

        return html`<ha-switch
            .checked=${toggle.checked}
            .disabled=${!!toggle.disabled}
            title=${toggle.title ?? nothing}
            @change=${onChange}
        >${toggle.label}${toggle.helper ? html`<span class="helper">${toggle.helper}</span>` : nothing}</ha-switch>`;
    }

    protected renderWithShowSwitch(field: TemplateResult, show: EditorShowSwitch): TemplateResult {
        return html`<div class="with-show">
            ${field}
            <div class="show">
                <span class="helper">${this.text('editor.common.show')}</span>
                <ha-switch .checked=${show.checked} .title=${show.title} @change=${show.onChange}></ha-switch>
            </div>
        </div>`;
    }

    /** Choice from a few values in one row - the whole row of buttons is under the label when it doesn't fit next to it. */
    protected renderChoice(choice: EditorChoice): TemplateResult {
        return html`<div class="choice">
            <span>${choice.label}</span>
            ${this.renderField({
        selector: { button_toggle: { options: choice.options } },
        value: choice.value,
        onChange: value => choice.onChange(value as string)
    })}
        </div>`;
    }

    protected renderSelect(select: EditorSelect): TemplateResult {
        return this.renderField({
            label: select.label,
            helper: select.helper,
            selector: { select: { mode: 'dropdown', options: select.options } },
            value: select.value,
            onChange: value => {
                if (value === undefined && select.value === select.defaultValue) {
                    this.resetField(select.label); // the shown default was cleared
                    return;
                }
                select.onChange(value === select.defaultValue ? undefined : value as string | undefined);
            }
        });
    }

    protected renderYaml(yaml: EditorYaml): TemplateResult {
        const isEmpty = (value: unknown) => value == null || typeof value === 'object' && !Object.keys(value).length;

        // the shortcuts of the text editor would be used also by the dashboard
        return html`<div class="yaml" @keydown=${(ev: Event) => ev.stopPropagation()}>
            ${this.renderField({
        label: yaml.label,
        helper: yaml.helper,
        selector: { object: {} },
        value: yaml.value,
        onChange: value => yaml.onChange(isEmpty(value) ? undefined : value)
    })}
        </div>`;
    }

    /**
     * Loads the action editor of Home Assistant by its selector, the element that comes with it is then rendered.
     * @param elementName Element that isn't loaded yet.
     */
    protected renderActionEditorLoader(elementName: string): TemplateResult {
        customElements.whenDefined(elementName).then(() => this.requestUpdate());
        return html`<ha-selector hidden .hass=${this.hass} .selector=${{ ui_action: {} }}></ha-selector>`;
    }

    protected renderNotice(message: string, actionText?: string, onAction?: Action): TemplateResult {
        return html`<ha-alert alert-type="warning">
            ${message}
            ${onAction ? html`<ha-button slot="action" appearance="plain" @click=${onAction}>${actionText}</ha-button>` : nothing}
        </ha-alert>`;
    }

    /** @param heading Anchor of the heading in README, without `#`. */
    protected renderDocumentation(heading: string, text: string): TemplateResult {
        return html`<a href=${`${RepositoryUrl}#${heading}`} target="_blank" rel="noopener">${text}</a>`;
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
        /* the label of the field has a margin (14px, HA 2026.12) */
        .yaml {
            margin-top: -8px;
        }
        [hidden] {
            display: none;
        }
        a {
            color: var(--primary-color);
        }
        h3 {
            margin: 4px 0 0;
            font-size: inherit;
            font-weight: var(--ha-font-weight-medium, 500);
        }
        .columns {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px 10px;
            align-items: start;
        }
        /* fields need more space than short toggles */
        @container (max-width: 400px) {
            .columns:not(.toggles) {
                grid-template-columns: minmax(0, 1fr);
            }
        }
        @container (max-width: 340px) {
            .columns.toggles {
                grid-template-columns: minmax(0, 1fr);
            }
        }
        .columns.toggles {
            column-gap: 24px;
        }
        .separated {
            margin-top: 12px;
        }
        hr {
            width: 100%;
            margin: 4px 0;
            border: none;
            border-top: 1px solid var(--divider-color);
        }
        /* the label isn't given to HA - on a narrow screen it would wrap the single buttons next to the label
           and keep them at the start (ha-selector-button-toggle.ts, HA 2026.12, no issue found),
           can be removed when HA puts the whole group under the label */
        .choice {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 4px 8px;
        }
        .choice ha-selector {
            margin-inline-start: auto;
        }
        /* phone, where the dialog is fullscreen: side padding of the buttons (ha-button.ts, HA 2026.12), more of them fit in one row */
        @media (max-width: 450px) {
            .choice ha-selector {
                --ha-space-4: 2px;
            }
        }
        /* a group inside of another one has the other background */
        .group {
            display: grid;
            gap: 8px;
            padding: 8px;
            border-radius: 8px;
            background: var(--hue-editor-group-background, var(--secondary-background-color));
        }
        .group > * {
            --hue-editor-group-background: var(--card-background-color);
        }
        /* looks as the upper part of the field, under its rounded corners */
        .entity-label {
            margin-bottom: -4px;
            padding: 6px 16px 4px;
            border-radius: var(--ha-border-radius-sm, 4px) var(--ha-border-radius-sm, 4px) 0 0;
            background: var(--ha-color-form-background);
            font-size: var(--ha-font-size-s, 12px);
            line-height: 1.2;
            color: var(--secondary-text-color);
        }
        .with-show {
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .with-show ha-selector {
            flex: 1;
        }
        .show {
            display: grid;
            gap: 2px;
            justify-items: center;
        }
        .helper {
            display: block;
            font-size: var(--ha-font-size-s, 12px);
            line-height: 1.35;
            color: var(--secondary-text-color);
        }
        .helper.warning {
            color: var(--warning-color);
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
    `;
}
