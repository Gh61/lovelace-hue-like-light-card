import { css, CSSResultGroup, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { styleMap } from 'lit-html/directives/style-map.js';
import { ColorResolver } from '../core/colors/color-resolvers';
import { Consts } from '../types/consts';
import { Action1, Action2 } from '../types/functions';
import { EditorColor } from './editor-color';
import { EditorField } from './editor-element';
import { EditorExpander } from './editor-expander';
import { EditorItemConfig } from './editor-item';
import { EditorItemList } from './editor-item-list';
import { isColor } from './option-parsers';

/**
 * Scenes from the `scenes` option with their settings.
 */
@customElement(EditorSceneList.ElementName)
export class EditorSceneList extends EditorItemList {
    public static readonly ElementName = 'hue-editor-scene-list' + Consts.ElementPostfix;
    public static readonly Domains = ['scene'];

    private static readonly DefaultActivation = 'scene.turn_on';
    private static readonly ActionPickerName = 'ha-service-picker';

    /** Text that isn't an action, it is shown but not used. */
    @state()
    private _refusedActivation?: string;

    @state()
    private _isActivationOpen = false;

    protected override readonly domains = EditorSceneList.Domains;
    protected override readonly canRepeat = true; // e.g. with another activation

    protected override get addLabel() {
        return this.text('editor.option.scenes.add');
    }

    protected override onItemOpened(item: EditorItemConfig): void {
        this._refusedActivation = undefined;
        this._isActivationOpen = item.activation != null || item.activationData != null;
    }

    private setActivation(item: EditorItemConfig, value: unknown, setValue: Action2<string, unknown>): void {
        const isAction = value === undefined || /^\w+\.\w+$/.test(value as string);
        this._refusedActivation = isAction ? undefined : value as string;
        if (isAction || item.activation !== undefined) {
            setValue('activation', isAction ? value : undefined);
        }
    }

    protected override renderBadge(item: EditorItemConfig) {
        const color = item.color;
        const isKnown = color === 'warm' || color === 'cold' || typeof color === 'string' && isColor(color);
        return isKnown
            ? html`<span class="dot" style=${styleMap({ background: ColorResolver.getColor(color).toString() })}></span>`
            : nothing;
    }

    protected override renderDetails(item: EditorItemConfig, setValue: Action2<string, unknown>) {
        return html`
            <div class="columns">
                ${this.renderTitle(item, setValue)}
                ${this.renderSceneIcon(item, setValue)}
            </div>
            ${EditorColor.render(this.hass, {
        label: this.text('editor.sceneItem.color'),
        value: typeof item.color === 'string' ? item.color : undefined,
        default: { label: this.text('editor.common.automatic'), icon: 'mdi:auto-fix' },
        specials: [EditorColor.getWarmColor(this.hass), EditorColor.getColdColor(this.hass)],
        onChange: color => setValue('color', color)
    })}
            ${EditorExpander.render({
        label: this.text('editor.sceneItem.activation'),
        isOpen: this._isActivationOpen,
        content: this.renderActivation(item, setValue),
        onToggle: isOpen => this._isActivationOpen = isOpen
    })}
        `;
    }

    private renderSceneIcon(item: EditorItemConfig, setValue: Action2<string, unknown>) {
        const isHidden = item.icon === '';
        let field: Partial<EditorField> = { selector: { icon: { placeholder: Consts.DefaultSceneIcon } } };
        if (isHidden) {
            field = { disabled: true, context: undefined }; // the field would show the icon of the entity from the context
        }

        return html`<div>
            ${this.renderWithShowSwitch(this.renderIcon(item, setValue, field), {
        title: this.text('editor.sceneItem.icon.show'),
        checked: !isHidden,
        onChange: () => setValue('icon', isHidden ? undefined : '')
    })}
            <span class="helper">${this.text('editor.sceneItem.icon.helper')}</span>
        </div>`;
    }

    private renderActivation(item: EditorItemConfig, setValue: Action2<string, unknown>) {
        return html`
            ${this.renderAction(item, value => this.setActivation(item, value, setValue))}
            ${this.renderYaml({
        label: this.text('editor.sceneItem.activationData'),
        helper: this.text('editor.sceneItem.activationData.helper'),
        value: item.activationData,
        onChange: value => setValue('activationData', value)
    })}
            ${this.renderDocumentation('custom-scene-activation', this.text('editor.sceneItem.activation.documentation'))}
        `;
    }

    private renderAction(item: EditorItemConfig, onChange: Action1<unknown>) {
        if (customElements.get(EditorSceneList.ActionPickerName))
            return this.renderActionPicker(item, onChange);

        // works also when Home Assistant doesn't have the picker any more
        return html`
            ${this.renderActionEditorLoader(EditorSceneList.ActionPickerName)}
            ${this.renderField({
        label: this.text('editor.sceneItem.activation.action'),
        selector: { text: {} },
        placeholder: EditorSceneList.DefaultActivation,
        value: this._refusedActivation ?? item.activation,
        onChange
    })}
            ${this._refusedActivation ? html`<span class="helper warning">${this.text('editor.sceneItem.activation.refused')}</span>` : nothing}
        `;
    }

    /** The picker needs `hass` before HA 2026.11 (https://github.com/home-assistant/frontend/pull/54942), remove it when that is the minimum. */
    private renderActionPicker(item: EditorItemConfig, onChange: Action1<unknown>) {
        const onValueChanged = (ev: CustomEvent<{ value?: string }>) => {
            ev.stopPropagation();
            onChange(ev.detail.value || undefined);
        };

        return html`<ha-service-picker
            show-service-id
            .hass=${this.hass}
            .label=${this.text('editor.sceneItem.activation.action')}
            .placeholder=${this.text('editor.common.defaultValue', EditorSceneList.DefaultActivation)}
            .value=${item.activation}
            @value-changed=${onValueChanged}
        ></ha-service-picker>`;
    }

    public static override styles: CSSResultGroup = [EditorItemList.styles, css`
        .details {
            display: grid;
            gap: 8px;
        }
        .dot {
            flex: none;
            width: 14px;
            height: 14px;
            margin-inline-end: 8px;
            border: 1px solid var(--outline-color);
            border-radius: 50%;
        }
    `];
}
