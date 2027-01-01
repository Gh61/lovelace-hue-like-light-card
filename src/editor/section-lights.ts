import { css, CSSResultGroup, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { HassWsClient } from '../core/hass-ws-client';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { EditorConfig } from './editor-config';
import { LocalizeKey } from './editor-element';
import { EditorItem } from './editor-item';
import { IItemsChangeEventDetail } from './editor-item-list';
import { EditorLightList } from './editor-light-list';
import { EditorSection } from './editor-section';
import { EditorSummary, SummaryPart } from './editor-summary';

/**
 * Lights of the card and its switch.
 */
@customElement(EditorLightsSection.ElementName)
export class EditorLightsSection extends EditorSection {
    public static readonly ElementName = 'hue-editor-lights' + Consts.ElementPostfix;

    public static getSummary(hass: HomeAssistant, config: EditorConfig): SummaryPart[] {
        if (!EditorLightsSection.hasLights(config))
            return [{ warning: localize(hass, 'editor.summary.noLights') }];

        const area = config.get('area');
        const floor = config.get('floor');
        const label = config.get('label');
        const groupEntity = config.get('groupEntity');
        const switchOnScene = config.get('switchOnScene');
        const lights = EditorLightsSection.getItems(config)
            .map(item => EditorItem.parse(item, EditorLightList.Domains))
            .filter(item => item != null);

        return EditorSummary.create([
            area && (hass.areas[HassWsClient.slugify(area)]?.name ?? area),
            floor && (hass.floors[HassWsClient.slugify(floor)]?.name ?? floor),
            label && localize(hass, 'editor.summary.label', '%s', label),
            EditorSummary.getItemNames(hass, lights),
            config.get('expandGroups') && localize(hass, 'editor.summary.expandGroups'),
            config.get('showSwitch') === false && localize(hass, 'editor.summary.noSwitch'),
            groupEntity && localize(hass, 'editor.summary.groupEntity', '%s', EditorSummary.getEntityName(hass, groupEntity)),
            switchOnScene && localize(hass, 'editor.summary.switchOnScene', '%s', EditorSummary.getEntityName(hass, switchOnScene))
        ]);
    }

    /** The card shows lights from `entity` and `entities` together. */
    private static getItems(config: EditorConfig): unknown[] {
        const { entity } = config.plain;
        return [...(entity ? [entity] : []), ...config.get('entities') ?? []];
    }

    private static hasLights(config: EditorConfig): boolean {
        return !!(config.get('area') || config.get('floor') || config.get('label') || EditorLightsSection.getItems(config).some(item => EditorItem.parse(item, EditorLightList.Domains)));
    }

    private setItems(items: unknown[]): void {
        // settings of the item can't be next to `entity`, there they belong to the card
        const isOnlyEntity = items.length === 1 && typeof items[0] === 'string' && !this.config.get('entities');
        this.changeConfig(isOnlyEntity
            ? this.config.with('entity', items[0], ['entities'])
            : this.config.with('entities', items.length ? items : undefined, ['entity']));
    }

    protected override render() {
        return html`
            ${EditorLightsSection.hasLights(this.config) ? nothing : this.renderNotice(this.text('editor.notice.noLights'))}
            <div class="columns">
                ${this.renderGroup('area', 'editor.option.area', { area: { entity: { domain: 'light' } } })}
                ${this.renderGroup('floor', 'editor.option.floor', { floor: { entity: { domain: 'light' } } })}
                ${this.renderGroup('label', 'editor.option.label', { label: {} })}
                ${this.renderOptionToggle('expandGroups', this.text('editor.option.expandGroups'), false, { helper: this.text('editor.option.expandGroups.helper') })}
            </div>
            <h3>${this.text('editor.option.entities')}</h3>
            ${this.renderItems()}
            <div class="switch">
                <h3>${this.text('editor.heading.switch')}</h3>
                ${this.renderOptionToggle('showSwitch', this.text('editor.common.show'), true, { title: this.text('editor.option.showSwitch') })}
            </div>
            ${this.renderSwitchSettings()}
        `;
    }

    private renderGroup(option: 'area' | 'floor' | 'label', label: LocalizeKey, selector: Parameters<EditorSection['renderOption']>[2]) {
        // the card accepts also the name
        const value = this.config.get(option);
        return this.renderOption(option, this.text(label), selector, { value: value && HassWsClient.slugify(value) });
    }

    private renderItems() {
        const tag = unsafeStatic(EditorLightList.ElementName);
        return html`<${tag}
            .hass=${this.hass}
            .items=${EditorLightsSection.getItems(this.config)}
            @items-change=${(ev: CustomEvent<IItemsChangeEventDetail>) => this.setItems(ev.detail.items)}
        ></${tag}>`;
    }

    /** The settings are used also without the switch on the card (in the Hue Screen), so the set ones stay visible. */
    private renderSwitchSettings() {
        const hasSwitch = this.config.get('showSwitch') !== false;
        const isVisible = (option: 'groupEntity' | 'switchOnScene') => hasSwitch || this.config.plain[option] != null;

        return html`<div class="columns">
            ${isVisible('groupEntity') ? this.renderOption('groupEntity', this.text('editor.option.groupEntity'), { entity: { filter: { domain: 'light' } } }, { helper: this.text('editor.option.groupEntity.helper') }) : nothing}
            ${isVisible('switchOnScene') ? this.renderOption('switchOnScene', this.text('editor.option.switchOnScene'), { entity: { filter: { domain: 'scene' } } }, { helper: this.text('editor.option.switchOnScene.helper') }) : nothing}
        </div>`;
    }

    public static override styles: CSSResultGroup = [EditorSection.styles, css`
        .switch {
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .switch h3 {
            margin: 0;
        }
    `];
}
