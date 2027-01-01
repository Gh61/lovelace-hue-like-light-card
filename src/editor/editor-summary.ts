import { css, html, TemplateResult } from 'lit';
import { join } from 'lit-html/directives/join.js';
import { styleMap } from 'lit-html/directives/style-map.js';
import { ColorExtended } from '../core/colors/color-extended';
import { computeStateNameFromEntityAttributes } from '../ha/common/entity/compute_state_name';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { EditorItemConfig } from './editor-item';

/** Part of a summary with a color shown as a dot behind the text. */
export interface ColorSummaryPart {
    text: string;
    color: string;
}

/** Part of a summary about something that should be fixed. */
export interface WarningSummaryPart {
    warning: string;
}

export type SummaryPart = string | ColorSummaryPart | WarningSummaryPart;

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
            border: 1px solid var(--outline-color, transparent);
            border-radius: 50%;
            vertical-align: -2px;
        }
        .warning {
            color: var(--warning-color);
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

    /** A special value (e.g. `theme-color`) is described by its name, other colors are shown. */
    public static createColor(hass: HomeAssistant, labelKey: Parameters<typeof localize>[1], color: string): SummaryPart {
        const text = localize(hass, labelKey);
        switch (color) {
            case ColorExtended.ThemeColor:
                return `${text}: ${localize(hass, 'editor.color.theme').toLowerCase()}`;
            case 'warm':
            case 'cold':
                return `${text}: ${localize(hass, `editor.color.${color}`).toLowerCase()}`;
            default:
                return { text, color };
        }
    }

    /**
     * @returns own title of the light or scene, or the name of its entity.
     */
    public static getItemName(hass: HomeAssistant, item: EditorItemConfig): string {
        return typeof item.title === 'string' && item.title ? item.title : EditorSummary.getEntityName(hass, item.entity);
    }

    /**
     * @returns names of the first items and the count of the others.
     */
    public static getItemNames(hass: HomeAssistant, items: EditorItemConfig[]): string {
        const maxNames = 2;
        const names = items.slice(0, maxNames).map(item => EditorSummary.getItemName(hass, item)).join(', ');
        return items.length > maxNames ? `${names} +${items.length - maxNames}` : names;
    }

    public static render(hass: HomeAssistant, parts: SummaryPart[]): TemplateResult {
        const shown: SummaryPart[] = parts.length > EditorSummary.MaxParts ? parts.slice(0, EditorSummary.MaxParts - 1) : [...parts];
        if (shown.length < parts.length) {
            shown.push(localize(hass, 'editor.summary.more', '%s', String(parts.length - shown.length)));
        }
        return html`${join(shown.map(EditorSummary.renderPart), ' · ')}`;
    }

    private static renderPart(part: SummaryPart): TemplateResult {
        if (typeof part === 'string')
            return html`${part}`;

        if ('warning' in part)
            return html`<span class="warning">${part.warning}</span>`;

        return html`${part.text}: <span class="color" role="img" aria-label=${part.color} style=${styleMap({ background: part.color })}></span>`;
    }
}
