import { css, CSSResultGroup, html, nothing, PropertyValues } from 'lit';
import { customElement } from 'lit/decorators.js';
import { HueApiProvider } from '../core/api-provider';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { EditorConfig } from './editor-config';
import { EditorCopy } from './editor-copy';
import { EditorSection } from './editor-section';
import { EditorSummary, SummaryPart } from './editor-summary';

/**
 * Visibility of the card and its API.
 */
@customElement(EditorAdvancedSection.ElementName)
export class EditorAdvancedSection extends EditorSection {
    public static readonly ElementName = 'hue-editor-advanced' + Consts.ElementPostfix;

    public static getSummary(hass: HomeAssistant, config: EditorConfig): SummaryPart[] {
        const apiId = config.get('apiId');

        return EditorSummary.create([
            config.get('isVisible') === false && localize(hass, 'editor.summary.hidden'),
            apiId && localize(hass, 'editor.summary.apiId', '%s', apiId)
        ], localize(hass, 'editor.summary.nothingSet'));
    }

    /** ID of the card before the changes, the edited card on the dashboard uses it. */
    private _savedApiId?: string;

    protected override willUpdate(changedProps: PropertyValues): void {
        super.willUpdate(changedProps);
        if (!this.hasUpdated) {
            this._savedApiId = this.config.get('apiId');
        }
    }

    private isUsedElsewhere(apiId: string): boolean {
        return HueApiProvider.getCardCount(apiId) > (apiId === this._savedApiId ? 1 : 0);
    }

    protected override render() {
        const apiId = this.config.get('apiId');
        const isUseless = this.config.get('isVisible') === false && !apiId;

        return html`
            ${this.renderOptionToggle('isVisible', this.text('editor.option.isVisible'), true, { helper: this.text('editor.option.isVisible.helper') })}
            ${this.renderOption('apiId', this.text('editor.option.apiId'), { text: {} }, { placeholder: 'living_room' })}
            ${apiId && this.isUsedElsewhere(apiId) ? this.renderNotice(this.text('editor.option.apiId.duplicate')) : nothing}
            ${isUseless ? this.renderNotice(this.text('editor.option.isVisible.useless')) : nothing}
            <div class="group guide">
                ${apiId ? this.renderApiGuide(apiId) : html`<span>${this.text('editor.option.apiId.helper')}</span>`}
                ${this.renderDocumentation('api-interface', this.text('editor.option.apiId.documentation'))}
            </div>
        `;
    }

    private renderApiGuide(apiId: string) {
        // the format is defined by HueApiProvider
        const hash = `#${Consts.ApiProviderName}:${apiId}_openHueScreen`;
        const isSafe = /^[\w-]+$/.test(apiId);

        return html`
            ${isSafe ? nothing : html`<span class="warning">${this.text('editor.option.apiId.characters')}</span>`}
            <span>${this.text('editor.option.apiId.sameView')}</span>
            ${EditorCopy.render(this.hass, hash)}
            <span>${this.text('editor.option.apiId.anywhere')}</span>
            ${EditorCopy.render(this.hass, location.origin + location.pathname + hash)}
        `;
    }

    public static override styles: CSSResultGroup = [EditorSection.styles, EditorSummary.Styles, css`
        .guide {
            gap: 4px;
            font-size: var(--ha-font-size-s, 12px);
            line-height: 1.4;
        }
    `];
}
