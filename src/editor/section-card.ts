import { css, CSSResultGroup, html, nothing, PropertyValues } from 'lit';
import { customElement } from 'lit/decorators.js';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { KnownIconSize, SliderType } from '../types/types-config';
import { AutoContent } from './auto-content';
import { EditorConfig } from './editor-config';
import { EditorFeatures } from './editor-features';
import { EditorSection } from './editor-section';
import { EditorSummary, SummaryPart } from './editor-summary';

/**
 * Content of the card: texts, icon and slider.
 */
@customElement(EditorCardSection.ElementName)
export class EditorCardSection extends EditorSection {
    public static readonly ElementName = 'hue-editor-card' + Consts.ElementPostfix;

    private readonly _autoContent = new AutoContent(() => this.requestUpdate());

    public static getSummary(hass: HomeAssistant, config: EditorConfig): SummaryPart[] {
        const title = config.get('title');
        const description = config.get('description');
        const infoEntity = config.get('infoEntity');
        const slider = config.get('slider');

        return EditorSummary.create([
            title && `“${title}”`,
            description === '' && localize(hass, 'editor.summary.noDescription'),
            description && localize(hass, 'editor.summary.ownDescription'),
            config.get('icon') && localize(hass, 'editor.summary.ownIcon'),
            EditorCardSection.getIconSizeSummary(hass, config.get('iconSize')),
            infoEntity && localize(hass, 'editor.summary.info', '%s', EditorSummary.getEntityName(hass, infoEntity)),
            slider === SliderType.Mushroom && localize(hass, 'editor.summary.mushroomSlider'),
            slider === SliderType.None && localize(hass, 'editor.summary.noSlider'),
            config.get('allowZero') && slider !== SliderType.None && localize(hass, 'editor.summary.allowZero'),
            config.get('liveUpdate') === false && localize(hass, 'editor.summary.noLiveUpdate')
        ], localize(hass, 'editor.summary.automaticCard'));
    }

    private static getIconSizeSummary(hass: HomeAssistant, iconSize: string | number | undefined): string | null {
        switch (iconSize || KnownIconSize.Original) {
            case KnownIconSize.Original:
                return null;
            case KnownIconSize.Big:
                return localize(hass, 'editor.summary.bigIcon');
            case KnownIconSize.Small:
                return localize(hass, 'editor.summary.smallIcon');
            default:
                return localize(hass, 'editor.summary.iconSize', '%s', String(iconSize));
        }
    }

    protected override willUpdate(changedProps: PropertyValues): void {
        super.willUpdate(changedProps);
        this._autoContent.update(this.hass, this.config);
    }

    private getIconSizeText(size: KnownIconSize): string {
        return this.text(`editor.option.iconSize.value.${size}`);
    }

    /**
     * @param value Text of a known size or a number.
     */
    private setIconSize(value: unknown): void {
        const size = Object.values(KnownIconSize).find(s => s === value || this.getIconSizeText(s) === value) ?? Number(String(value).replace(',', '.'));
        const isRefused = typeof size === 'number' && !(size > 0);
        if (value === undefined || size === KnownIconSize.Original) {
            this.setOption('iconSize', undefined);
        }
        else if (!isRefused) {
            this.setOption('iconSize', size);
        }

        // also when the shown default was cleared
        if (isRefused) {
            this.resetField(this.text('editor.option.iconSize'));
        }
    }

    protected override render() {
        return html`
            <div class="columns">
                ${this.renderOption('title', this.text('editor.option.title'), { text: {} }, { placeholder: this._autoContent.title ?? this.text('editor.common.automatic') })}
                ${this.renderDescription()}
                <ha-input-helper-text>
                    ${this.text('editor.textTemplate.helper')}
                    ${this.renderDocumentation('text-template', this.text('editor.textTemplate.documentation'))}
                </ha-input-helper-text>
                ${this.renderOption('icon', this.text('editor.option.icon'), { icon: { placeholder: this._autoContent.icon } })}
                ${this.renderIconSize()}
            </div>
            ${this.renderSlider()}
            <hr>
            ${this.renderOption('infoEntity', this.text('editor.option.infoEntity'), { entity: {} }, { helper: this.text('editor.option.infoEntity.helper') })}
        `;
    }

    private renderDescription() {
        const isHidden = this.config.get('description') === '';
        const placeholder = isHidden
            ? this.text('editor.option.description.hidden')
            : this._autoContent.description ?? this.text('editor.common.automatic');

        const field = this.renderOption('description', this.text('editor.option.description'), { text: {} }, { placeholder, disabled: isHidden });
        return this.renderWithShowSwitch(field, {
            title: this.text('editor.option.description.show'),
            checked: !isHidden,
            onChange: () => this.setOption('description', isHidden ? undefined : false)
        });
    }

    private renderIconSize() {
        const iconSize = this.config.get('iconSize') || KnownIconSize.Original;

        // HA 2026.12 and older show the value instead of its label in a select with custom values, so the values are the texts
        // (https://github.com/home-assistant/frontend/pull/56626). Use the sizes as the values when the minimum is HA 2027.1.
        const options = [KnownIconSize.Small, KnownIconSize.Original, KnownIconSize.Big]
            .map(size => this.getIconSizeText(size))
            .map(text => ({ value: text, label: text }));

        return this.renderField({
            label: this.text('editor.option.iconSize'),
            helper: this.text('editor.option.iconSize.helper'),
            selector: { select: { mode: 'dropdown', custom_value: true, options } },
            value: typeof iconSize === 'number' ? String(iconSize) : this.getIconSizeText(iconSize),
            onChange: value => this.setIconSize(value)
        });
    }

    private renderSlider() {
        const hasMushroom = EditorFeatures.hasMushroom();
        const slider = this.config.get('slider') || SliderType.Default;
        const isUnavailable = slider === SliderType.Mushroom && !hasMushroom;

        const options = [
            { value: SliderType.Default, label: this.text('editor.option.slider.value.default') },
            { value: SliderType.Mushroom, label: this.text('editor.option.slider.value.mushroom') },
            { value: SliderType.None, label: this.text('editor.option.slider.value.none') }
        ].filter(o => o.value !== SliderType.Mushroom || hasMushroom);

        const choice = this.renderChoice({
            label: this.text('editor.option.slider'),
            options,
            value: isUnavailable ? SliderType.Default : slider,
            onChange: value => this.setOption('slider', value === SliderType.Default ? undefined : value)
        });

        return html`
            <div class="separated">${choice}</div>
            ${isUnavailable ? this.renderUnavailable('slider', this.text('editor.option.slider.unavailable')) : nothing}
            <div class="columns toggles">
                ${this.renderOptionToggle('allowZero', this.text('editor.option.allowZero'), false, { disabled: slider === SliderType.None })}
                ${this.renderOptionToggle('liveUpdate', this.text('editor.option.liveUpdate'), true)}
            </div>
        `;
    }

    public static override styles: CSSResultGroup = [EditorSection.styles, css`
        /* belongs to both fields above */
        ha-input-helper-text {
            grid-column: 1 / -1;
            margin: -4px 0 4px;
        }
    `];
}
