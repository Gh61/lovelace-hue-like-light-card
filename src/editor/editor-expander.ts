import { css, CSSResultGroup, html, LitElement, nothing, TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { classMap } from 'lit-html/directives/class-map.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { Consts } from '../types/consts';
import { Action1 } from '../types/functions';

export interface EditorExpanderField {
    label: string;
    /** Shown next to the label while the content is hidden. */
    summary?: TemplateResult;
    isOpen: boolean;
    content: TemplateResult;
    /** Called with the new state. */
    onToggle: Action1<boolean>;
}

/**
 * Less important settings inside of a section, they slide out under their label.
 */
@customElement(EditorExpander.ElementName)
export class EditorExpander extends LitElement {
    public static readonly ElementName = 'hue-editor-expander' + Consts.ElementPostfix;

    @property({ attribute: false })
    public field: EditorExpanderField;

    /** The content and the summary are slotted, so they keep the styles of the element that renders them. */
    public static render(field: EditorExpanderField): TemplateResult {
        const tag = unsafeStatic(EditorExpander.ElementName);
        return staticHtml`<${tag} .field=${field}>
            ${field.summary ? html`<span slot="summary">${field.summary}</span>` : nothing}
            ${field.content}
        </${tag}>`;
    }

    protected override render() {
        const { label, isOpen, onToggle } = this.field;

        return html`
            <button aria-expanded=${isOpen} @click=${() => onToggle(!isOpen)}>
                <ha-icon icon="mdi:chevron-double-down"></ha-icon>
                <span class="label">${label}</span>
                ${isOpen ? nothing : html`<slot name="summary"></slot>`}
            </button>
            <div class=${classMap({ 'content': true, 'open': isOpen })}>
                <div class="clip"><div class="items"><slot></slot></div></div>
            </div>
        `;
    }

    public static override styles: CSSResultGroup = css`
        :host {
            display: block;
            min-width: 0;
            border-radius: 8px;
            background: var(--hue-editor-group-background, var(--secondary-background-color));
        }
        /* a group inside of the content has the other background */
        ::slotted(*) {
            --hue-editor-group-background: var(--card-background-color);
        }
        button {
            display: flex;
            align-items: center;
            gap: 8px;
            width: 100%;
            min-height: 36px;
            padding: 0 8px;
            border: none;
            background: none;
            color: inherit;
            font: inherit;
            text-align: start;
            cursor: pointer;
        }
        .label {
            font-weight: var(--ha-font-weight-medium, 500);
            white-space: nowrap;
        }
        ::slotted([slot=summary]) {
            font-size: var(--ha-font-size-s, 12px);
            line-height: 1.35;
            color: var(--secondary-text-color);
        }
        ha-icon {
            transition: transform 0.3s;
        }
        button[aria-expanded=true] ha-icon {
            transform: rotate(180deg);
        }
        /* same animation as of the sections */
        .content {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            grid-template-rows: 0fr;
            visibility: hidden;
            transition: grid-template-rows 0.3s cubic-bezier(0.4, 0, 0.2, 1), visibility 0.3s;
        }
        .content.open {
            grid-template-rows: 1fr;
            visibility: visible;
        }
        .clip {
            min-height: 0;
            overflow: hidden;
        }
        .items {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 8px;
            padding: 0 8px 8px;
        }
    `;
}
