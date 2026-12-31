import { css, LitElement, nothing, PropertyValues } from 'lit';
import { html, unsafeStatic } from 'lit/static-html.js';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit-html/directives/class-map.js';
import { styleMap } from 'lit-html/directives/style-map.js';
import { fireEvent } from '../ha/common/dom/fire_event';
import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { LovelaceCardEditor } from '../ha/panels/lovelace/types';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { Action, Func2 } from '../types/functions';
import { EditorCardMod } from './editor-card-mod';
import { EditorConfig } from './editor-config';
import { LocalizeKey } from './editor-element';
import { EditorFeatures } from './editor-features';
import { IEditorChangeEventDetail } from './editor-section';
import { EditorSummary, SummaryPart } from './editor-summary';
import { EditorAdvancedSection } from './section-advanced';
import { EditorCardSection } from './section-card';
import { EditorHueScreenSection } from './section-hue-screen';
import { EditorInteractionsSection } from './section-interactions';
import { EditorLightsSection } from './section-lights';
import { EditorStyleSection } from './section-style';

declare global {
    interface HASSDomEvents {
        /** Defined by HA in `hui-element-editor.ts`, the dialog reads the new config from it. */
        'config-changed': { config: LovelaceCardConfig };
    }
}

interface SectionInfo {
    id: string;
    titleKey: LocalizeKey;
    icon: string;
    color: string;
    elementName: string;
    getSummary: Func2<HomeAssistant, EditorConfig, SummaryPart[]>;
}

/** The colors go through the gradient of the version printed to the console (`VersionNotifier`). */
const Sections: SectionInfo[] = [
    {
        id: 'lights',
        titleKey: 'editor.section.lights',
        icon: 'mdi:lightbulb-group',
        color: '#0046FF',
        elementName: EditorLightsSection.ElementName,
        getSummary: EditorLightsSection.getSummary
    },
    {
        id: 'card',
        titleKey: 'editor.section.card',
        icon: 'mdi:card-outline',
        color: '#6917FF',
        elementName: EditorCardSection.ElementName,
        getSummary: EditorCardSection.getSummary
    },
    {
        id: 'style',
        titleKey: 'editor.section.style',
        icon: 'mdi:palette',
        color: '#BE00FB',
        elementName: EditorStyleSection.ElementName,
        getSummary: EditorStyleSection.getSummary
    },
    {
        id: 'hue-screen',
        titleKey: 'editor.section.hueScreen',
        icon: 'mdi:cellphone',
        color: '#FF00F3',
        elementName: EditorHueScreenSection.ElementName,
        getSummary: EditorHueScreenSection.getSummary
    },
    {
        id: 'interactions',
        titleKey: 'editor.section.interactions',
        icon: 'mdi:gesture-tap',
        color: '#FF0072',
        elementName: EditorInteractionsSection.ElementName,
        getSummary: EditorInteractionsSection.getSummary
    },
    {
        id: 'advanced',
        titleKey: 'editor.section.advanced',
        icon: 'mdi:cog',
        color: '#FF2E21',
        elementName: EditorAdvancedSection.ElementName,
        getSummary: EditorAdvancedSection.getSummary
    }
];

/**
 * Visual editor of the card, shown by Home Assistant in the dialog for editing the card.
 */
@customElement(HueLikeLightCardEditor.ElementName)
export class HueLikeLightCardEditor extends LitElement implements LovelaceCardEditor {
    public static readonly ElementName = 'hue-like-light-card-editor' + Consts.ElementPostfix;

    @property({ attribute: false })
    public hass: HomeAssistant;

    @state()
    private _config?: EditorConfig;

    /** Only one section is open at a time. */
    @state()
    private _openSection: string | null = Sections[0].id;

    /** Known already at the start of the animation, so that the header changes its height together with the content. */
    @state()
    private _sectionWithoutSummary: string | null = Sections[0].id;

    /** The content of a section is created when it is opened for the first time and then it stays. */
    @state()
    private _createdSections: ReadonlySet<string> = new Set([Sections[0].id]);

    private _stopWatchingFeatures?: Action;

    /** Must not throw - HA would replace the editor by its code editor. */
    public setConfig(config: LovelaceCardConfig): void {
        if (config !== this._config?.plain) {
            this._config = new EditorConfig(EditorCardMod.restore(this, config));
        }
    }

    private changeConfig(config: LovelaceCardConfig): void {
        this._config = new EditorConfig(config);
        EditorCardMod.store(this, config);
        // a copy, HA changes the config from the event
        fireEvent(this, 'config-changed', { config: { ...config } });
    }

    private onSectionWillChange(ev: CustomEvent<{ expanded: boolean }>, id: string): void {
        // the event bubbles also from panels inside of the section
        if (ev.target !== ev.currentTarget)
            return;

        if (ev.detail.expanded) {
            this._createdSections = new Set([...this._createdSections, id]);
            this._sectionWithoutSummary = id;
        }
        else if (this._sectionWithoutSummary === id) {
            this._sectionWithoutSummary = null;
        }
    }

    private onSectionChanged(ev: CustomEvent<{ expanded: boolean }>, id: string): void {
        if (ev.target !== ev.currentTarget)
            return;

        if (ev.detail.expanded) {
            this._openSection = id;
        }
        else if (this._openSection === id) {
            this._openSection = null;
        }
    }

    public override connectedCallback(): void {
        super.connectedCallback();
        this._stopWatchingFeatures = EditorFeatures.onLoaded(() => {
            // a new object, so that also the sections are drawn again
            this._config = this._config && new EditorConfig(this._config.plain);
        });
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._stopWatchingFeatures?.();
        this._stopWatchingFeatures = undefined;
    }

    protected override updated(changedProps: PropertyValues): void {
        super.updated(changedProps);

        // a longer section above the opened one could have been closed
        if (changedProps.has('_openSection') && changedProps.get('_openSection') !== undefined && this._openSection) {
            this.renderRoot.querySelector(`#${this._openSection}`)?.scrollIntoView({ block: 'nearest' });
        }
    }

    protected override render() {
        if (!this.hass || !this._config)
            return nothing;

        return Sections.map(section => this.renderSection(section, this._config!));
    }

    private renderSection(section: SectionInfo, config: EditorConfig) {
        const isOpen = this._openSection === section.id;
        const tag = unsafeStatic(section.elementName);

        return html`<ha-expansion-panel
            outlined
            id=${section.id}
            .header=${localize(this.hass, section.titleKey)}
            .expanded=${isOpen}
            @expanded-will-change=${(ev: CustomEvent) => this.onSectionWillChange(ev, section.id)}
            @expanded-changed=${(ev: CustomEvent) => this.onSectionChanged(ev, section.id)}
        >
            <span slot="leading-icon" class="icon" style=${styleMap({ color: section.color })}><ha-icon icon=${section.icon}></ha-icon></span>
            <span slot="secondary" class=${classMap({ 'summary': true, 'hidden': this._sectionWithoutSummary === section.id })}>
                ${EditorSummary.render(this.hass, section.getSummary(this.hass, config))}
            </span>
            ${this._createdSections.has(section.id)
        ? html`<${tag}
                    class="content"
                    .hass=${this.hass}
                    .config=${config}
                    @editor-change=${(ev: CustomEvent<IEditorChangeEventDetail>) => this.changeConfig(ev.detail.config)}
                ></${tag}>`
        : nothing}
        </ha-expansion-panel>`;
    }

    public static override styles = [EditorSummary.Styles, css`
        :host {
            display: grid;
            gap: 6px;
        }
        ha-expansion-panel {
            --expansion-panel-summary-padding: 2px 8px;
            --expansion-panel-content-padding: 0;
            min-width: 0;
        }
        /* a padding of the panel would stay visible in a collapsed section */
        .content {
            padding: 0 10px 10px;
        }
        .icon {
            display: grid;
            place-items: center;
            flex: none;
            width: 28px;
            height: 28px;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.85);
            --mdc-icon-size: 19px;
        }
        .summary {
            display: -webkit-box;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 2;
            line-clamp: 2;
            overflow: hidden;
            font-size: 11.5px;
            font-weight: var(--ha-font-weight-normal, 400);
            line-height: 1.35;
            max-height: 2.7em;
            transition: max-height 0.3s cubic-bezier(0.4, 0, 0.2, 1), visibility 0.3s;
        }
        .summary.hidden {
            max-height: 0;
            visibility: hidden;
        }
    `];
}
