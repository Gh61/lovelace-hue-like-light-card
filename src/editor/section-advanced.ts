import { css, CSSResultGroup, html, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { EditorConfig } from './editor-config';
import { EditorCopy } from './editor-copy';
import { RepositoryUrl } from './editor-element';
import { EditorFeatures } from './editor-features';
import { EditorSection } from './editor-section';
import { EditorSummary, SummaryPart } from './editor-summary';

/**
 * Visibility of the card, its API and styles of card-mod.
 */
@customElement(EditorAdvancedSection.ElementName)
export class EditorAdvancedSection extends EditorSection {
    public static readonly ElementName = 'hue-editor-advanced' + Consts.ElementPostfix;

    public static getSummary(hass: HomeAssistant, config: EditorConfig): SummaryPart[] {
        const apiId = config.get('apiId');
        const hasStyles = config.get('card_mod') != null || config.get('style') != null;

        return EditorSummary.create([
            config.get('isVisible') === false && localize(hass, 'editor.summary.hidden'),
            apiId && localize(hass, 'editor.summary.apiId', '%s', apiId),
            hasStyles && EditorFeatures.hasCardMod() && localize(hass, 'editor.summary.cardMod')
        ], localize(hass, 'editor.summary.nothingSet'));
    }

    protected override render() {
        const apiId = this.config.get('apiId');
        const isUseless = this.config.get('isVisible') === false && !apiId;

        return html`
            ${this.renderOptionToggle('isVisible', this.text('editor.isVisible'), true, { helper: this.text('editor.isVisible.helper') })}
            ${this.renderOption('apiId', this.text('editor.apiId'), { text: {} }, { placeholder: 'living_room' })}
            ${isUseless ? this.renderNotice(this.text('editor.isVisible.useless')) : nothing}
            <div class="guide">
                ${apiId ? this.renderApiGuide(apiId) : html`<span>${this.text('editor.apiId.helper')}</span>`}
                <a href=${RepositoryUrl + '#api-interface'} target="_blank" rel="noopener">${this.text('editor.apiId.documentation')}</a>
            </div>
            ${EditorFeatures.hasCardMod() ? this.renderCardMod() : nothing}
        `;
    }

    private renderApiGuide(apiId: string) {
        // the format is defined by HueApiProvider
        const hash = `#${Consts.ApiProviderName}:${apiId}_openHueScreen`;
        const isSafe = /^[\w-]+$/.test(apiId);

        return html`
            ${isSafe ? nothing : html`<span class="warning">${this.text('editor.apiId.characters')}</span>`}
            <span>${this.text('editor.apiId.sameView')}</span>
            ${EditorCopy.render(this.hass, hash)}
            <span>${this.text('editor.apiId.anywhere')}</span>
            ${EditorCopy.render(this.hass, location.origin + location.pathname + hash)}
        `;
    }

    private renderCardMod() {
        return html`
            ${this.renderYaml({
        label: this.text('editor.cardMod'),
        helper: this.text('editor.cardMod.helper'),
        value: this.config.get('card_mod'),
        onChange: value => this.setOption('card_mod', value)
    })}
            ${this.config.get('style') != null ? this.renderYaml({
        label: this.text('editor.cardMod.old'),
        value: this.config.get('style'),
        onChange: value => this.setOption('style', value)
    }) : nothing}
        `;
    }

    public static override styles: CSSResultGroup = [EditorSection.styles, EditorSummary.Styles, css`
        .guide {
            display: grid;
            gap: 4px;
            padding: 8px;
            border-radius: 8px;
            background: var(--secondary-background-color);
            font-size: var(--ha-font-size-s, 12px);
            line-height: 1.4;
        }
        a {
            color: var(--primary-color);
        }
    `];
}
