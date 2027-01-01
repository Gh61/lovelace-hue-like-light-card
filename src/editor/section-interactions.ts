import { css, CSSResultGroup, html, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { HomeAssistant } from '../ha/types';
import { Consts } from '../types/consts';
import { EditorAction } from './editor-action';
import { ActionOption, EditorActions } from './editor-actions';
import { EditorConfig } from './editor-config';
import { EditorSection } from './editor-section';
import { SummaryPart } from './editor-summary';

/**
 * Actions of the card for its gestures.
 */
@customElement(EditorInteractionsSection.ElementName)
export class EditorInteractionsSection extends EditorSection {
    public static readonly ElementName = 'hue-editor-interactions' + Consts.ElementPostfix;

    /** Shown also when they are not set. */
    private static readonly MainOptions: ActionOption[] = ['tap_action', 'hold_action'];

    /** Options that were added or shown once stay visible, until the editor is closed. */
    private readonly _shownOptions = new Set<ActionOption>(EditorInteractionsSection.MainOptions);

    public static getSummary(hass: HomeAssistant, config: EditorConfig): SummaryPart[] {
        return EditorActions.Options.flatMap(option => {
            const action = EditorActions.getAction(config, option);
            return action || EditorInteractionsSection.MainOptions.includes(option)
                ? [EditorActions.getSummary(hass, option, action ?? EditorActions.getDefaultAction(config, option))]
                : [];
        });
    }

    protected override willUpdate(): void {
        for (const option of EditorActions.Options) {
            if (EditorActions.getAction(this.config, option) || this.config.isInvalid(option)) {
                this._shownOptions.add(option);
            }
        }
    }

    private addOption(ev: CustomEvent<{ item: { value: ActionOption } }>): void {
        ev.stopPropagation();
        this._shownOptions.add(ev.detail.item.value);
        this.requestUpdate();
    }

    protected override render() {
        const shown = EditorActions.Options.filter(option => this._shownOptions.has(option));
        const hidden = EditorActions.Options.filter(option => !this._shownOptions.has(option));

        return html`
            ${shown.map(option => this.renderAction(option))}
            ${hidden.length ? this.renderMenu(hidden) : nothing}
        `;
    }

    private renderAction(option: ActionOption) {
        const action = EditorActions.getAction(this.config, option);
        const isDoubleTap = option.includes('double_tap') && action && action.action !== 'none';

        return EditorAction.render(this.hass, {
            label: EditorActions.getLabel(this.hass, option),
            helper: isDoubleTap ? this.text('editor.gesture.double_tap.helper') : undefined,
            action,
            defaultAction: EditorActions.getDefaultAction(this.config, option),
            onChange: value => this.changeConfig(this.config.with(option, value, [...EditorActions.getDeprecated(option)]))
        });
    }

    private renderMenu(options: ActionOption[]) {
        // the event would close also the edit dialog
        const stopClosed = (ev: Event) => ev.stopPropagation();

        return html`<ha-dropdown @wa-select=${this.addOption} @closed=${stopClosed}>
            <ha-button slot="trigger" appearance="filled">
                <ha-icon slot="start" icon="mdi:plus"></ha-icon>${this.hass.localize('ui.components.form-optional-actions.add')}
            </ha-button>
            ${options.map(option => html`<ha-dropdown-item .value=${option}>${EditorActions.getLabel(this.hass, option)}</ha-dropdown-item>`)}
        </ha-dropdown>`;
    }

    public static override styles: CSSResultGroup = [EditorSection.styles, css`
        ha-dropdown > ha-button {
            justify-self: start;
        }
        ha-button ha-icon {
            --mdc-icon-size: 18px;
        }
    `];
}
