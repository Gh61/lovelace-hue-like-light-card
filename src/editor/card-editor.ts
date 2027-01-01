import { css, LitElement, nothing, PropertyValues } from 'lit';
import { html, unsafeStatic } from 'lit/static-html.js';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit-html/directives/class-map.js';
import { styleMap } from 'lit-html/directives/style-map.js';
import { ColorGradient } from '../core/colors/color-gradient';
import { fireEvent } from '../ha/common/dom/fire_event';
import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { LovelaceCardEditor } from '../ha/panels/lovelace/types';
import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { Consts } from '../types/consts';
import { Action, Func2 } from '../types/functions';
import { EditorConfig } from './editor-config';
import { EditorDeprecated } from './editor-deprecated';
import { LocalizeKey } from './editor-element';
import { EditorFeatures } from './editor-features';
import { IEditorChangeEventDetail } from './editor-section';
import { EditorState } from './editor-state';
import { EditorSummary, SummaryPart } from './editor-summary';
import { EditorAdvancedSection } from './section-advanced';
import { EditorCardSection } from './section-card';
import { EditorHueScreenSection } from './section-hue-screen';
import { EditorInteractionsSection } from './section-interactions';
import { EditorLightsSection } from './section-lights';
import { EditorStyleSection } from './section-style';
import { EditorYamlSection, ICodeValidityEventDetail } from './section-yaml';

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
    elementName: string;
    getSummary: Func2<HomeAssistant, EditorConfig, SummaryPart[]>;
    /** Can be open together with another section. */
    isIndependent?: boolean;
}

const HueScreenId = 'hue-screen';
const YamlSectionId = 'yaml';

const Sections: SectionInfo[] = [
    {
        id: 'lights',
        titleKey: 'editor.section.lights',
        icon: 'mdi:lightbulb-group',
        elementName: EditorLightsSection.ElementName,
        getSummary: EditorLightsSection.getSummary
    },
    {
        id: 'card',
        titleKey: 'editor.section.card',
        icon: 'mdi:card-outline',
        elementName: EditorCardSection.ElementName,
        getSummary: EditorCardSection.getSummary
    },
    {
        id: 'style',
        titleKey: 'editor.section.style',
        icon: 'mdi:palette',
        elementName: EditorStyleSection.ElementName,
        getSummary: EditorStyleSection.getSummary
    },
    {
        id: HueScreenId,
        titleKey: 'editor.section.hueScreen',
        icon: 'mdi:cellphone',
        elementName: EditorHueScreenSection.ElementName,
        getSummary: EditorHueScreenSection.getSummary
    },
    {
        id: 'interactions',
        titleKey: 'editor.section.interactions',
        icon: 'mdi:gesture-tap',
        elementName: EditorInteractionsSection.ElementName,
        getSummary: EditorInteractionsSection.getSummary
    },
    {
        id: 'advanced',
        titleKey: 'editor.section.advanced',
        icon: 'mdi:cog',
        elementName: EditorAdvancedSection.ElementName,
        getSummary: EditorAdvancedSection.getSummary
    },
    {
        id: YamlSectionId,
        titleKey: 'editor.section.yaml',
        icon: 'mdi:code-braces',
        elementName: EditorYamlSection.ElementName,
        getSummary: EditorYamlSection.getSummary,
        isIndependent: true
    }
];

/** Colors of the section icons. */
const SectionColors = new ColorGradient(Consts.VersionColors).getColors(Sections.length);

/**
 * Visual editor of the card, shown by Home Assistant in the dialog for editing the card.
 */
@customElement(HueLikeLightCardEditor.ElementName)
export class HueLikeLightCardEditor extends LitElement implements LovelaceCardEditor {
    public static readonly ElementName = 'hue-like-light-card-editor' + Consts.ElementPostfix;

    /** The animation of `ha-expansion-panel` takes 300 ms. */
    private static readonly PanelAnimationTime = 350;
    private static readonly CreateSectionsDelay = 500;

    @property({ attribute: false })
    public hass: HomeAssistant;

    @state()
    private _config?: EditorConfig;

    /** Only one section is open at a time, except the independent ones. */
    @state()
    private _openSections: ReadonlySet<string> = new Set([Sections[0].id]);

    /** Known already at the start of the animation, so that the header changes its height together with the content. */
    @state()
    private _sectionsWithoutSummary: ReadonlySet<string> = this._openSections;

    /** The content of a section is created when it is opened for the first time, or in advance, and then it stays. */
    @state()
    private _createdSections: ReadonlySet<string> = this._openSections;

    @state()
    private _isCodeInvalid = false;

    /** The section opened as the last one, it is kept in the view. */
    private _followedSection?: string;

    private _stopWatchingFeatures?: Action;

    /** Must not throw - HA would replace the editor by its code editor. */
    public setConfig(config: LovelaceCardConfig): void {
        if (config !== this._config?.plain) {
            this._config = new EditorConfig(config);
            this.updateState();
        }
    }

    /** Must be called before HA creates the preview for a new config. */
    private updateState(): void {
        if (this._config) {
            EditorState.set(this._config.plain, this._openSections.has(HueScreenId));
        }
    }

    private changeConfig(config: LovelaceCardConfig): void {
        this._config = new EditorConfig(config);
        this.updateState();
        // a copy, HA changes the config from the event
        fireEvent(this, 'config-changed', { config: { ...config } });
    }

    private onSectionWillChange(ev: CustomEvent<{ expanded: boolean }>, id: string): void {
        // the event bubbles also from panels inside of the section
        if (ev.target !== ev.currentTarget)
            return;

        if (ev.detail.expanded) {
            this._createdSections = new Set([...this._createdSections, id]);
        }
        this._sectionsWithoutSummary = HueLikeLightCardEditor.toggleSection(this._sectionsWithoutSummary, id, ev.detail.expanded);
    }

    private onSectionChanged(ev: CustomEvent<{ expanded: boolean }>, id: string): void {
        if (ev.target !== ev.currentTarget)
            return;

        const openSections = HueLikeLightCardEditor.toggleSection(this._openSections, id, ev.detail.expanded);
        if (ev.detail.expanded) {
            [...this._openSections].filter(other => !openSections.has(other)).forEach(other => this.collapse(other));
            this._followedSection = id;
        }
        else if (this._openSections.has(id)) {
            // a section that is being opened is set after the others are closed
            this._followedSection = undefined;
        }
        this._openSections = openSections;
        this.updateState();
    }

    /** The panel is animated only when it is closed by its header, a change of `expanded` closes it at once and the dialog jumps (HA 2026.12.3). */
    private collapse(id: string): void {
        this.renderRoot.querySelector(`#${id}`)?.shadowRoot?.querySelector<HTMLElement>('#summary')?.click();
    }

    /** Keeps the opened section in the view while the one above it is closing. */
    private followSection(id: string): void {
        const end = performance.now() + HueLikeLightCardEditor.PanelAnimationTime;
        const follow = () => {
            if (this._followedSection !== id || !this.isConnected)
                return;

            this.renderRoot.querySelector(`#${id}`)?.scrollIntoView({ block: 'nearest' });
            if (performance.now() < end) {
                requestAnimationFrame(follow);
            }
        };
        follow();
    }

    private static toggleSection(sections: ReadonlySet<string>, id: string, isOpen: boolean): ReadonlySet<string> {
        const isIndependent = (sectionId: string) => !!Sections.find(s => s.id === sectionId)?.isIndependent;
        const others = [...sections].filter(other => other !== id && (!isOpen || isIndependent(id) || isIndependent(other)));
        return new Set(isOpen ? [...others, id] : others);
    }

    public override connectedCallback(): void {
        super.connectedCallback();
        this.updateState();
        this._stopWatchingFeatures = EditorFeatures.onLoaded(() => {
            // a new object, so that also the sections are drawn again
            this._config = this._config && new EditorConfig(this._config.plain);
        });
    }

    public override disconnectedCallback(): void {
        super.disconnectedCallback();
        EditorState.clear();
        this._stopWatchingFeatures?.();
        this._stopWatchingFeatures = undefined;
    }

    /** Fields of HA are loaded when they are used for the first time, the panel would be opened with a wrong height. */
    protected override firstUpdated(changedProps: PropertyValues): void {
        super.firstUpdated(changedProps);
        setTimeout(() => {
            const ids = Sections.filter(s => !s.isIndependent).map(s => s.id);
            this._createdSections = new Set([...this._createdSections, ...ids]);
        }, HueLikeLightCardEditor.CreateSectionsDelay);
    }

    protected override updated(changedProps: PropertyValues): void {
        super.updated(changedProps);

        if (changedProps.has('_openSections') && this._followedSection && this._openSections.has(this._followedSection)) {
            this.followSection(this._followedSection);
        }
    }

    protected override render() {
        if (!this.hass || !this._config)
            return nothing;

        return html`
            ${this.renderDeprecated(this._config)}
            ${Sections.map(section => this.renderSection(section, this._config!))}
        `;
    }

    private renderDeprecated(config: EditorConfig) {
        const options = EditorDeprecated.getOptions(config);
        return options.length ? html`<ha-alert alert-type="info">
            ${localize(this.hass, 'editor.notice.deprecated', '%s', options.join(', '))}
            <ha-button class="replace" appearance="plain" @click=${() => this.changeConfig(EditorDeprecated.replace(config))}>
                ${localize(this.hass, 'editor.notice.deprecated.replace')}
            </ha-button>
        </ha-alert>` : nothing;
    }

    private renderSection(section: SectionInfo, config: EditorConfig) {
        const isCodeInvalid = section.id === YamlSectionId && this._isCodeInvalid;
        const summary = isCodeInvalid ? [{ warning: localize(this.hass, 'editor.summary.invalidCode') }] : section.getSummary(this.hass, config);

        return html`<ha-expansion-panel
            outlined
            id=${section.id}
            .header=${localize(this.hass, section.titleKey)}
            .expanded=${this._openSections.has(section.id)}
            @expanded-will-change=${(ev: CustomEvent) => this.onSectionWillChange(ev, section.id)}
            @expanded-changed=${(ev: CustomEvent) => this.onSectionChanged(ev, section.id)}
        >
            <span slot="leading-icon" class="icon" style=${styleMap({ color: SectionColors[Sections.indexOf(section)].toString() })}><ha-icon icon=${section.icon}></ha-icon></span>
            <span slot="secondary" class=${classMap({ 'summary': true, 'hidden': this._sectionsWithoutSummary.has(section.id) })}>
                ${EditorSummary.render(this.hass, summary)}
            </span>
            ${this._createdSections.has(section.id) ? this.renderSectionContent(section, config) : nothing}
        </ha-expansion-panel>`;
    }

    private renderSectionContent(section: SectionInfo, config: EditorConfig) {
        const tag = unsafeStatic(section.elementName);
        return html`<${tag}
            class="content"
            .hass=${this.hass}
            .config=${config}
            @editor-change=${(ev: CustomEvent<IEditorChangeEventDetail>) => this.changeConfig(ev.detail.config)}
            @code-validity=${(ev: CustomEvent<ICodeValidityEventDetail>) => this._isCodeInvalid = !ev.detail.isValid}
        ></${tag}>`;
    }

    public static override styles = [EditorSummary.Styles, css`
        :host {
            display: grid;
            gap: 6px;
            --hue-editor-header-background: var(--input-fill-color, transparent);
        }
        .replace {
            display: block;
            width: fit-content;
            margin-inline-start: -12px;
        }
        ha-expansion-panel {
            --expansion-panel-summary-padding: 2px 8px;
            --expansion-panel-content-padding: 0;
            min-width: 0;
            /* the panel fills the header only when it is focused, with square corners - filled below instead */
            --input-fill-color: transparent;
        }
        ha-expansion-panel::part(summary) {
            border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
            transition: background-color 0.3s;
        }
        ha-expansion-panel::part(summary):focus,
        ha-expansion-panel[expanded]::part(summary) {
            background-color: var(--hue-editor-header-background);
        }
        /* a padding of the panel would stay visible in a collapsed section */
        .content {
            padding: 10px;
            --input-fill-color: var(--hue-editor-header-background);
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
