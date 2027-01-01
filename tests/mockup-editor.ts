import { LovelaceCardConfig } from '../src/ha/data/lovelace/config/card';
import { HomeAssistant } from '../src/ha/types';
import { EditorConfig } from '../src/editor/editor-config';
import { EditorSection, IEditorChangeEventDetail } from '../src/editor/editor-section';
import { LocalizeKey } from '../src/editor/editor-element';
import { localize } from '../src/localize/localize';
import { hassMockup } from './mockup-hass-states';

// jsdom has no CSS.supports - only what the tests need
window.CSS = { ...window.CSS, supports: (_: string, value: string) => /^#[0-9a-f]{3,8}$|^rgb\(|^var\(|^oklch\(|^(red|orange)$/.test(value) } as typeof CSS;

// and no canvas, which is used for the names of colors - it keeps the notations that can't be written as hex
const namedColors: Record<string, string> = { red: '#ff0000', orange: '#ffa500' };
HTMLCanvasElement.prototype.getContext = (() => ({
    set fillStyle(color: string) {
        this._color = namedColors[color] ?? color;
    },
    get fillStyle() {
        return this._color;
    },
    _color: ''
})) as unknown as typeof HTMLCanvasElement.prototype.getContext;

/** Texts of Home Assistant are the last parts of their keys. */
export const editorHass = { ...hassMockup, language: 'en', services: {}, areas: {}, floors: {}, localize: (key: string) => key.split('.').pop() } as unknown as HomeAssistant;

/** The text is only JSON. */
export class HaYamlEditorMockup extends HTMLElement {
    public readonly values: unknown[] = [];
    /** Text written by the user. */
    public text?: string;

    public get yaml() {
        return this.text ?? JSON.stringify(this.values[this.values.length - 1]);
    }

    public setValue(value: unknown) {
        this.values.push(value);
    }
}
customElements.define('ha-yaml-editor', HaYamlEditorMockup);

type HaInput = HTMLElement & { label: string, value: unknown, placeholder: string, disabled: boolean };

/** Section of the editor on the page. Every change is applied to its config, as the editor does it. */
export class SectionTester<T extends EditorSection> {
    public readonly changes: LovelaceCardConfig[] = [];

    private constructor(public readonly section: T) { }

    public static async create<T extends EditorSection>(elementName: string, config: Record<string, unknown>, hass: Partial<HomeAssistant> = {}): Promise<SectionTester<T>> {
        const section = document.createElement(elementName) as T;
        const tester = new SectionTester(section);
        section.hass = { ...editorHass, ...hass };
        section.config = new EditorConfig(config as LovelaceCardConfig);
        section.addEventListener('editor-change', ev => {
            const changed = (ev as CustomEvent<IEditorChangeEventDetail>).detail.config;
            tester.changes.push(changed);
            section.config = new EditorConfig(changed);
        });
        document.body.appendChild(section);
        await tester.update();
        return tester;
    }

    public get root() {
        return this.section.renderRoot as ShadowRoot;
    }

    /** Finds the elements also inside of the other elements of the editor. */
    public findAll<E extends Element = HTMLElement>(selector: string, root: ParentNode = this.root): E[] {
        const inner = [...root.querySelectorAll('*')].flatMap(e => e.shadowRoot ? this.findAll<E>(selector, e.shadowRoot) : []);
        return [...root.querySelectorAll<E>(selector), ...inner];
    }

    /** Waits also for the automatic content. */
    public async update() {
        await this.section.updateComplete;
        await new Promise(resolve => setTimeout(resolve));
        await this.section.updateComplete;
    }

    public findField(label: LocalizeKey): HaInput | undefined {
        const text = localize('en', label);
        return this.findAll<HaInput>('ha-selector').find(e => (e.label ?? e.placeholder ?? e.closest('.choice')?.firstElementChild?.textContent) === text);
    }

    public getField(label: LocalizeKey): HaInput {
        const field = this.findField(label);
        if (!field)
            throw new Error(`Field '${label}' not found.`);
        return field;
    }

    public findToggle(label: LocalizeKey): HTMLInputElement | undefined {
        const text = localize('en', label);
        return this.findAll<HTMLInputElement>('ha-switch').find(e => e.title === text || e.childNodes[1]?.textContent === text || e.textContent?.startsWith(text));
    }

    /** Changes the value by the input of Home Assistant. */
    public async setField(label: LocalizeKey, value: unknown): Promise<LovelaceCardConfig> {
        this.getField(label).dispatchEvent(new CustomEvent('value-changed', { detail: { value } }));
        await this.update();
        return this.changes[this.changes.length - 1];
    }

    public async toggle(label: LocalizeKey): Promise<LovelaceCardConfig> {
        const toggle = this.findToggle(label)!;
        toggle.checked = !toggle.checked;
        toggle.dispatchEvent(new Event('change'));
        await this.update();
        return this.changes[this.changes.length - 1];
    }
}
