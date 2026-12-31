import { css, CSSResultGroup, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { styleMap } from 'lit-html/directives/style-map.js';
import { ColorResolver } from '../core/colors/color-resolvers';
import { Consts } from '../types/consts';
import { Action2 } from '../types/functions';
import { EditorColor } from './editor-color';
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

    /** Text that isn't an action, it is shown but not used. */
    @state()
    private _refusedActivation?: string;

    /** Until the user opens or closes it, it is open when something is set. */
    @state()
    private _isActivationOpen?: boolean;

    protected override readonly domains = EditorSceneList.Domains;

    protected override get addLabel() {
        return this.text('editor.scenes.add');
    }

    protected override onItemOpened(): void {
        this._refusedActivation = undefined;
        this._isActivationOpen = undefined;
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
            ${this.renderTitleAndIcon(item, setValue, Consts.DefaultSceneIcon)}
            ${this.renderToggle({
        label: this.text('editor.scenes.noIcon'),
        checked: item.icon === '',
        onChange: checked => setValue('icon', checked ? '' : undefined)
    })}
            ${EditorColor.render(this.hass, {
        label: this.text('editor.scenes.color'),
        value: typeof item.color === 'string' ? item.color : undefined,
        default: { label: this.text('editor.automatic'), icon: 'mdi:auto-fix' },
        specials: [EditorColor.getWarmColor(this.hass), EditorColor.getColdColor(this.hass)],
        onChange: color => setValue('color', color)
    })}
            <details
                ?open=${this._isActivationOpen ?? (item.activation != null || item.activationData != null)}
                @toggle=${(ev: Event) => this._isActivationOpen = (ev.currentTarget as HTMLDetailsElement).open}
            >
                <summary>${this.text('editor.scenes.activation')}</summary>
                ${this.renderField({
        label: this.text('editor.scenes.activation.action'),
        selector: { text: {} },
        placeholder: EditorSceneList.DefaultActivation,
        value: this._refusedActivation ?? item.activation,
        onChange: value => this.setActivation(item, value, setValue)
    })}
                ${this._refusedActivation ? html`<span class="helper warning">${this.text('editor.scenes.activation.refused')}</span>` : nothing}
                ${this.renderYaml({
        label: this.text('editor.scenes.activationData'),
        helper: this.text('editor.scenes.activationData.helper'),
        value: item.activationData,
        onChange: value => setValue('activationData', value)
    })}
            </details>
        `;
    }

    public static override styles: CSSResultGroup = [EditorItemList.styles, css`
        .details {
            display: grid;
            gap: 8px;
        }
        summary {
            padding: 4px 0;
            cursor: pointer;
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
