import { css, CSSResultGroup, html, nothing, PropertyValues, TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import memoizeOne from 'memoize-one';
import { HomeAssistant } from '../ha/types';
import { CardActions } from '../types/card-actions';
import { Consts } from '../types/consts';
import { Action1 } from '../types/functions';
import { CardActionConfig, CardActionName } from '../types/types-config';
import { EditorActions } from './editor-actions';
import { EditorElement, EditorField } from './editor-element';

export interface EditorActionField {
    label: string;
    helper?: string;
    action?: CardActionConfig;
    defaultAction: CardActionConfig;
    /** Called with undefined for the default action. */
    onChange: Action1<CardActionConfig | undefined>;
}

/** An action that doesn't have to be complete. */
type ActionDraft = { action: CardActionName } & Record<string, unknown>;

/**
 * Choice of an action with its settings. HA has its own one, but it knows only the actions of HA.
 */
@customElement(EditorAction.ElementName)
export class EditorAction extends EditorElement {
    public static readonly ElementName = 'hue-editor-action' + Consts.ElementPostfix;

    private static readonly DefaultValue = 'default';
    private static readonly ServiceControlName = 'ha-service-control';

    @property({ attribute: false })
    public field: EditorActionField;

    /**
     * The action chosen here, shown instead of the saved one until the saved one changes. This element is rendered again
     * before the saved action comes back, and the fields of the previous action would replace the field the user is writing into.
     * An action that doesn't have all that the card needs is only here, it is not saved. Undefined also when the default was chosen.
     */
    @state()
    private _draft?: ActionDraft;

    /** The last action set by the user here, the saved one can be changed also elsewhere (YAML code). */
    private _changedAction?: ActionDraft;

    public static render(hass: HomeAssistant, field: EditorActionField): TemplateResult {
        const tag = unsafeStatic(EditorAction.ElementName);
        return staticHtml`<${tag} .hass=${hass} .field=${field}></${tag}>`;
    }

    protected override willUpdate(changedProps: PropertyValues<this>): void {
        const oldField = changedProps.get('field');
        if (oldField && JSON.stringify(oldField.action) !== JSON.stringify(this.field.action)) {
            this._draft = undefined;
        }
    }

    private setAction(action: ActionDraft | undefined): void {
        this._changedAction = action;
        this._draft = action;
        if (!action || EditorAction.isComplete(action)) {
            this.field.onChange(action as CardActionConfig | undefined);
        }
    }

    private static isComplete(action: ActionDraft): boolean {
        try {
            new CardActions({ tap_action: action as unknown as CardActionConfig });
            return true;
        }
        catch {
            return false;
        }
    }

    private static getName(action: { action: string } | undefined): string | undefined {
        return action?.action === 'call-service' ? 'perform-action' : action?.action;
    }

    private changeName(name: string | undefined): void {
        if (name === EditorAction.getName(this.field.action)) {
            this._draft = undefined; // back to the saved action, its settings must not be lost
            return;
        }
        this.setAction(name ? { action: name as CardActionName } : undefined);
    }

    private changeData(action: ActionDraft, data: Record<string, unknown>): void {
        const result: ActionDraft = { ...action, ...data };
        for (const key of Object.keys(result)) {
            if (result[key] === undefined) {
                delete result[key];
            }
        }
        this.setAction(result);
    }

    protected override render() {
        const { label, helper, defaultAction } = this.field;
        const action = this._draft ?? this.field.action as ActionDraft | undefined;
        const name = EditorAction.getName(action);
        const isIncomplete = !!this._draft && !EditorAction.isComplete(this._draft);

        const defaultText = this.hass.localize('ui.panel.lovelace.editor.action-editor.actions.default_action');
        const names = name === 'fire-dom-event' ? [...EditorActions.Names, name] : EditorActions.Names;

        return html`
            ${this.renderSelect({
        label,
        helper,
        options: [
            { value: EditorAction.DefaultValue, label: `${defaultText} (${EditorActions.describe(this.hass, defaultAction)})` },
            ...names.map(value => ({ value, label: EditorActions.getActionName(this.hass, value) }))
        ],
        value: name ?? EditorAction.DefaultValue,
        defaultValue: EditorAction.DefaultValue,
        onChange: value => this.changeName(value)
    })}
            <div class="data">${action ? this.renderData(action) : nothing}${isIncomplete ? html`<span class="helper warning">${this.text('editor.action.incomplete')}</span>` : nothing}</div>
        `;
    }

    private renderData(action: ActionDraft) {
        const getHaText = (key: 'navigation_path' | 'url_path' | 'pipeline_id' | 'start_listening') => this.hass.localize(`ui.panel.lovelace.editor.action-editor.${key}`);

        switch (action.action) {
            case 'scene':
                return this.renderDataField(action, 'scene', { label: this.text('editor.action.field.scene'), selector: { entity: { filter: { domain: 'scene' } } } });
            case 'more-info':
                return this.renderDataField(action, 'entity', { label: this.text('editor.action.field.entity'), helper: this.text('editor.action.field.entity.helper'), selector: { entity: {} } });
            case 'navigate':
                return this.renderDataField(action, 'navigation_path', { label: getHaText('navigation_path'), selector: { navigation: {} } });
            case 'url':
                return this.renderDataField(action, 'url_path', { label: getHaText('url_path'), selector: { text: {} } });
            case 'assist':
                return html`
                    ${this.renderDataField(action, 'pipeline_id', { label: getHaText('pipeline_id'), selector: { assist_pipeline: { include_last_used: true } } })}
                    ${this.renderToggle({
        label: getHaText('start_listening'),
        checked: !!action.start_listening,
        onChange: isOn => this.changeData(action, { start_listening: isOn || undefined })
    })}
                `;
            case 'perform-action':
            case 'call-service':
                return this.renderServiceControl(action);
            case 'fire-dom-event':
                return html`<span class="helper">${this.text('editor.action.onlyYaml')}</span>`;
            default:
                return nothing;
        }
    }

    private renderDataField(action: ActionDraft, key: string, field: Omit<EditorField, 'value' | 'onChange'>) {
        return this.renderField({
            ...field,
            value: action[key],
            onChange: value => this.changeData(action, { [key]: value })
        });
    }

    /**
     * The same object for the same action - the control shows the data again for a new one, also while the user is writing them.
     * It fills in the default data when there is no `data` key, that must not happen only by showing a saved action.
     */
    private readonly _getServiceValue = memoizeOne((action: ActionDraft) => {
        const { perform_action, service, target } = action;
        const isChangedHere = JSON.stringify(action) === JSON.stringify(this._changedAction);
        const data = action.data ?? action.service_data ?? (isChangedHere ? undefined : {});
        return { action: perform_action ?? service ?? '', target, ...(data ? { data } : null) };
    });

    private renderServiceControl(action: ActionDraft) {
        if (!customElements.get(EditorAction.ServiceControlName))
            return this.renderActionEditorLoader(EditorAction.ServiceControlName);

        const onChange = (ev: CustomEvent<{ value: { action?: string, data?: unknown, target?: unknown } }>) => {
            ev.stopPropagation();
            const { value } = ev.detail;
            this.changeData(action, {
                action: 'perform-action',
                perform_action: value.action || undefined,
                data: value.data,
                target: value.target,
                service: undefined,
                service_data: undefined
            });
        };

        return html`<ha-service-control
            narrow
            .hass=${this.hass}
            .value=${this._getServiceValue(action)}
            @value-changed=${onChange}
        ></ha-service-control>`;
    }

    public static override styles: CSSResultGroup = [EditorElement.styles, css`
        ha-service-control {
            display: block;
            --service-control-padding: 0;
        }
        .data {
            display: grid;
            gap: 8px;
            margin-inline-start: 4px;
            padding-inline-start: 10px;
            border-inline-start: 2px solid var(--divider-color);
        }
        .data:empty {
            display: none;
        }
    `];
}
