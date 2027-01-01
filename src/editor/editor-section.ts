import { PropertyValues, TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { Selector } from '../ha/data/selector';
import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { CardOption, EditorConfig } from './editor-config';
import { EditorElement, EditorField, EditorToggle } from './editor-element';
import { ParsedOptions } from './option-parsers';

export interface IEditorChangeEventDetail {
    /** The new config of the card. */
    config: LovelaceCardConfig;
}

/** Options with true / false. */
type BooleanOption = { [K in CardOption]: ParsedOptions[K] extends boolean ? K : never }[CardOption];

/**
 * Content of one section of the visual editor. Never changes the config itself, a new one is sent by the `editor-change` event.
 */
export abstract class EditorSection extends EditorElement {
    @property({ attribute: false })
    public config: EditorConfig;

    /** The last config sent by this section. */
    private _sentConfig?: LovelaceCardConfig;

    protected changeConfig(config: LovelaceCardConfig): void {
        this._sentConfig = config;
        this.dispatchEvent(new CustomEvent<IEditorChangeEventDetail>('editor-change', { detail: { config } }));
    }

    /**
     * @returns whether the value of the option was changed by something else than this section (YAML code, another section).
     */
    protected isChangedElsewhere(changedProps: PropertyValues, option: CardOption): boolean {
        const oldConfig = changedProps.get('config') as EditorConfig | undefined;
        const value = JSON.stringify(this.config.plain[option]);
        return !!oldConfig && value !== JSON.stringify(oldConfig.plain[option]) && value !== JSON.stringify(this._sentConfig?.[option]);
    }

    /**
     * @param value New value of the option, undefined removes it.
     */
    protected setOption(option: CardOption, value: unknown): void {
        if (value !== undefined || option in this.config.plain) {
            this.changeConfig(this.config.with(option, value));
        }
    }

    /** Input for an option whose value is written as it is. */
    protected renderOption(option: CardOption, label: string, selector: Selector, field: Partial<EditorField> = {}): TemplateResult {
        return this.renderField({
            label,
            selector,
            value: this.config.get(option),
            onChange: value => this.setOption(option, value),
            ...field
        });
    }

    /** Toggle for an option with true / false, the default isn't written to the config. */
    protected renderOptionToggle(option: BooleanOption, label: string, defaultValue: boolean, toggle: Partial<EditorToggle> = {}): TemplateResult {
        return this.renderToggle({
            label,
            checked: this.config.get(option) ?? defaultValue,
            onChange: checked => this.setOption(option, checked === defaultValue ? undefined : checked),
            ...toggle
        });
    }

    /** Notice about an option set to something that isn't available on this page. */
    protected renderUnavailable(option: CardOption, message: string): TemplateResult {
        return this.renderNotice(message, this.text('editor.common.remove'), () => this.setOption(option, undefined));
    }
}
