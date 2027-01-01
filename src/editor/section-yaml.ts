import { css, CSSResultGroup, html, nothing, PropertyValues } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import { styleMap } from 'lit-html/directives/style-map.js';
import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { EditorConfig } from './editor-config';
import { EditorCopy } from './editor-copy';
import { EditorProblem, EditorProblems } from './editor-problems';
import { EditorSection } from './editor-section';
import { SummaryPart } from './editor-summary';

/** `ha-yaml-editor` of Home Assistant. */
interface HaYamlEditor extends HTMLElement {
    readonly yaml: string;
    setValue(value: unknown): void;
}

export interface ICodeValidityEventDetail {
    isValid: boolean;
}

/**
 * The whole config as an editable code. Code with an error isn't used until it is fixed or replaced by a change in the form.
 */
@customElement(EditorYamlSection.ElementName)
export class EditorYamlSection extends EditorSection {
    public static readonly ElementName = 'hue-editor-yaml' + Consts.ElementPostfix;

    @query('ha-yaml-editor')
    private _editor: HaYamlEditor;

    @state()
    private _error?: string;

    @state()
    private _hasType = false;

    /** Digits of the last line number, the line numbers of the editor are as wide as this one. */
    @state()
    private _lineDigits = 1;

    /** Config of the shown code, to find out changes made elsewhere. */
    private _shownConfig = '';

    public static getSummary(hass: HomeAssistant, config: EditorConfig): SummaryPart[] {
        const problems = EditorProblems.find(hass, config);
        return [problems.length
            ? { warning: localize(hass, 'editor.summary.problems', '%s', String(problems.length)) }
            : localize(hass, 'editor.summary.code')];
    }

    private getOptions(): Omit<LovelaceCardConfig, 'type'> {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { type, ...options } = this.config.plain;
        return options;
    }

    /** The order of the options isn't important, card-mod puts its option always to the end. */
    private static serialize(options: Record<string, unknown>): string {
        return JSON.stringify(Object.keys(options).sort().map(key => [key, options[key]]));
    }

    private updateLineDigits(): void {
        const lineCount = this._editor.yaml.split('\n').length;
        this._lineDigits = String(lineCount).length;
    }

    private setError(error: string | undefined): void {
        if (this._error !== error) {
            this._error = error;
            this.dispatchEvent(new CustomEvent<ICodeValidityEventDetail>('code-validity', { detail: { isValid: !error } }));
        }
    }

    /** The code is replaced only by a change made elsewhere, so that the cursor stays in its place. */
    protected override updated(changedProps: PropertyValues<this>): void {
        super.updated(changedProps);
        if (!changedProps.has('config'))
            return;

        const options = this.getOptions();
        const shownConfig = EditorYamlSection.serialize(options);
        if (shownConfig !== this._shownConfig) {
            this._shownConfig = shownConfig;
            this._hasType = false;
            this.setError(undefined);
            this._editor.setValue(options);
            this.updateLineDigits();
        }
    }

    private onCodeChanged(ev: CustomEvent<{ value: unknown, isValid: boolean, errorMsg?: string }>): void {
        ev.stopPropagation();
        this.updateLineDigits();
        const isEmpty = !this._editor.yaml.replace(/^\s*#.*$/gm, '').trim(); // for HA only comments are an error
        const { isValid, errorMsg } = ev.detail;
        const value = isEmpty ? {} : ev.detail.value;
        if (!isEmpty && !isValid || value == null || typeof value !== 'object' || Array.isArray(value)) {
            this.setError(errorMsg || this.text('editor.yaml.notOptions'));
            return;
        }

        this.setError(undefined);
        this._hasType = 'type' in value;
        const options: Record<string, unknown> = { ...value };
        delete options.type;

        const shownConfig = EditorYamlSection.serialize(options);
        if (shownConfig !== this._shownConfig) {
            this._shownConfig = shownConfig;
            this.changeConfig({ type: this.config.plain.type, ...options });
        }
    }

    protected override render() {
        const { type } = this.config.plain;
        const typeLine = `type: ${type}`;
        // the colors of the code editor of HA
        const coloredLine = html`<span style="color: var(--codemirror-property, #905)">type</span><span
            style="color: var(--codemirror-def, #8DA6CE)">:</span> <span style="color: var(--codemirror-string, #07a)">${type}</span>`;
        const problems = EditorProblems.find(this.hass, this.config);
        if (this._hasType) {
            problems.unshift({ code: 'type', text: this.text('editor.problem.type') });
        }

        return html`
            <div class="code">
                <div class="type" style=${styleMap({ '--hue-editor-line-digits': this._lineDigits })}>
                    <span class="gutter" aria-hidden="true"><span>0</span></span>
                    ${EditorCopy.render(this.hass, typeLine, () => `${typeLine}\n${this._editor.yaml}`, coloredLine)}
                </div>
                <ha-yaml-editor
                    in-dialog
                    disable-fullscreen
                    .hass=${this.hass}
                    .showErrors=${false}
                    @value-changed=${this.onCodeChanged}
                    @keydown=${(ev: Event) => ev.stopPropagation()}
                ></ha-yaml-editor>
            </div>
            ${this._error ? html`<ha-alert alert-type="error">${this._error}<br>${this.text('editor.yaml.invalid')}</ha-alert>` : nothing}
            ${problems.length ? this.renderProblems(problems) : nothing}
            <div class="footer">
                ${this.renderDocumentation('configuration', this.text('editor.yaml.documentation'))}
                <span class="helper">${Consts.Version}</span>
            </div>
        `;
    }

    private renderProblems(problems: EditorProblem[]) {
        return html`<ha-alert alert-type="warning">
            ${problems.map(problem => html`<div><code>${problem.code}</code> - ${problem.text}</div>`)}
        </ha-alert>`;
    }

    public static override styles: CSSResultGroup = [EditorSection.styles, css`
        .code {
            overflow: hidden;
            border: 1px solid var(--divider-color);
            border-radius: 8px;
        }
        .type {
            display: flex;
            --hue-editor-code-size: 14px;
            background: var(--code-editor-background-color, var(--card-background-color));
        }
        .type > :last-child {
            flex: 1;
            padding: 2px 4px 2px 6px;
        }
        /* continues the line numbers of the editor, their sizes and colors are from HA 2026.12 */
        .gutter {
            display: flex;
            align-items: center;
            padding-right: 30px;
            border-right: 1px solid var(--secondary-text-color);
            background: var(--code-editor-gutter-color, var(--secondary-background-color));
            color: var(--secondary-text-color);
            font-family: var(--ha-font-family-code, monospace);
            font-size: var(--hue-editor-code-size);
            user-select: none;
        }
        .gutter > span {
            box-sizing: border-box;
            width: calc(var(--hue-editor-line-digits, 1) * 1ch + 8px);
            min-width: 20px;
            padding: 0 3px 0 5px;
            text-align: right;
        }
        ha-yaml-editor {
            /* no rounded corners under the first line - of the editor and of its toolbar (HA 2026.12) */
            --mdc-shape-small: 0;
            --ha-border-radius-sm: 0;
        }
        ha-alert code {
            font-family: var(--ha-font-family-code, monospace);
            overflow-wrap: anywhere;
        }
        .footer {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
        }
    `];
}
