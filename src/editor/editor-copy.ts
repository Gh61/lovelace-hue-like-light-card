import { css, html, LitElement, TemplateResult } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { fireEvent } from '../ha/common/dom/fire_event';
import { copyToClipboard } from '../ha/common/util/copy-clipboard';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { Func } from '../types/functions';

declare global {
    interface HASSDomEvents {
        /** Shows a toast in HA. */
        'hass-notification': { message: string };
    }
}

/**
 * Code with a button that copies it.
 */
@customElement(EditorCopy.ElementName)
export class EditorCopy extends LitElement {
    public static readonly ElementName = 'hue-editor-copy' + Consts.ElementPostfix;

    @property({ attribute: false })
    public hass: HomeAssistant;

    /** The code to copy. */
    @property()
    public code = '';

    /** The shown code, when it isn't a plain text. */
    @property({ attribute: false })
    public content?: TemplateResult;

    /** The copied text, when it is the whole configuration and not only the shown code. */
    @property({ attribute: false })
    public getText?: Func<string>;

    @query('.content')
    private _content: HTMLElement;

    public static render(hass: HomeAssistant, code: string, getText?: Func<string>, content?: TemplateResult): TemplateResult {
        const tag = unsafeStatic(EditorCopy.ElementName);
        return staticHtml`<${tag} .hass=${hass} .code=${code} .getText=${getText} .content=${content}></${tag}>`;
    }

    private async copy(): Promise<void> {
        // the text has to be inside of the edit dialog, which doesn't let the focus out
        await copyToClipboard(this.getText?.() ?? this.code, this._content);
        fireEvent(this, 'hass-notification', { message: this.hass.localize('ui.common.copied_clipboard') });
    }

    protected override render() {
        const label = this.getText ? localize(this.hass, 'editor.yaml.copy') : this.hass.localize('ui.common.copy');
        return html`
            <div class="content">
                <code>${this.content ?? this.code}</code>
                <ha-icon-button .label=${label} title=${label} @click=${this.copy}><ha-icon icon="mdi:content-copy"></ha-icon></ha-icon-button>
            </div>
        `;
    }

    public static override styles = css`
        :host {
            display: block;
            min-width: 0;
        }
        .content {
            display: flex;
            align-items: center;
            gap: 4px;
        }
        code {
            flex: 1;
            min-width: 0;
            overflow-wrap: anywhere;
            font-family: var(--ha-font-family-code, monospace);
            font-size: var(--hue-editor-code-size, 12px);
        }
        ha-icon-button {
            --ha-icon-button-size: 32px;
            --mdc-icon-button-size: 32px;
            --mdc-icon-size: 16px;
        }
        ha-icon-button ha-icon {
            display: flex;
        }
    `;
}
