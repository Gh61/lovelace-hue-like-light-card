import { css, html, nothing, TemplateResult } from 'lit';
import { join } from 'lit-html/directives/join.js';
import { styleMap } from 'lit-html/directives/style-map.js';
import { computeStateNameFromEntityAttributes } from '../ha/common/entity/compute_state_name';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';

/** Part of a summary with a color shown as a dot behind the text. */
export interface ColorSummaryPart {
    text: string;
    color: string;
}

export type SummaryPart = string | ColorSummaryPart;

/**
 * Summaries of the settings shown in the headers of the collapsed sections.
 */
export class EditorSummary {
    private static readonly MaxParts = 5;

    public static readonly Styles = css`
        .color {
            display: inline-block;
            width: 10px;
            height: 10px;
            border: 1px solid var(--outline-color);
            border-radius: 50%;
            vertical-align: -1px;
        }
    `;

    /**
     * @param parts Parts of the summary, the most important first. Falsy ones are left out.
     * @param emptyText Used when there are no parts.
     */
    public static create(parts: (SummaryPart | false | null | undefined)[], emptyText?: string): SummaryPart[] {
        const result = parts.filter(part => !!part) as SummaryPart[];
        return !result.length && emptyText ? [emptyText] : result;
    }

    public static getEntityName(hass: HomeAssistant, entityId: string): string {
        return computeStateNameFromEntityAttributes(entityId, hass.states[entityId]?.attributes ?? {});
    }

    public static render(hass: HomeAssistant, parts: SummaryPart[]): TemplateResult {
        const shown: SummaryPart[] = parts.length > EditorSummary.MaxParts ? parts.slice(0, EditorSummary.MaxParts - 1) : [...parts];
        if (shown.length < parts.length) {
            shown.push(localize(hass, 'editor.summary.more', '%s', String(parts.length - shown.length)));
        }
        return html`${join(shown.map(EditorSummary.renderPart), ' · ')}`;
    }

    private static renderPart(part: SummaryPart): TemplateResult {
        const text = typeof part === 'string' ? part : part.text;
        return html`${text}${typeof part === 'string'
            ? nothing
            : html`: <span class="color" role="img" aria-label=${part.color} style=${styleMap({ background: part.color })}></span>`}`;
    }
}
