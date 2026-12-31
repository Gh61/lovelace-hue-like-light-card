import { LovelaceCardConfig } from '../src/ha/data/lovelace/config/card';
import { HueLikeLightCard } from '../src/hue-like-light-card';
import { EditorSection } from '../src/editor/editor-section';
import { OptionParsers } from '../src/editor/option-parsers';
import { HueLikeLightCardEditor } from '../src/editor/card-editor';
import './mockup-ha-elements';
import { editorHass } from './mockup-editor';

const type = 'custom:test';

const create = async (config: Record<string, unknown>) => {
    const editor = HueLikeLightCard.getConfigElement() as HueLikeLightCardEditor;
    const changes: LovelaceCardConfig[] = [];
    editor.addEventListener('config-changed', ev => changes.push((ev as unknown as { detail: { config: LovelaceCardConfig } }).detail.config));
    editor.hass = editorHass;
    editor.setConfig({ type, ...config });
    document.body.appendChild(editor);
    await editor.updateComplete;
    return { editor, changes };
};

type Panel = HTMLElement & { expanded: boolean };

const setExpanded = async (editor: HueLikeLightCardEditor, panel: Element, expanded: boolean) => {
    for (const name of ['expanded-will-change', 'expanded-changed']) {
        panel.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: { expanded } }));
    }
    await editor.updateComplete;
};

const getPanels = (editor: HueLikeLightCardEditor) => {
    const panels = [...editor.renderRoot.querySelectorAll<Panel>('ha-expansion-panel')];
    panels.forEach(panel => panel.scrollIntoView = jest.fn());
    return panels;
};

describe('HueLikeLightCardEditor', () => {
    // deprecated options
    beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));

    it('should send the change to Home Assistant as a new config', async () => {
        const { editor, changes } = await create({ entity: 'light.test', unknown: 1 });
        const config = { type, entity: 'light.test' };
        editor.renderRoot.querySelector('ha-expansion-panel > :last-child')!.dispatchEvent(new CustomEvent('editor-change', { detail: { config } }));

        expect(changes).toEqual([config]);
        expect(changes[0]).not.toBe(config);
    });

    it('should not fail and not change the config for any content', async () => {
        const values = [null, 0, 5, '', 'x', true, [], {}, [null, 5, {}, 'x', [[]]], { action: 'x', entity: 5 }, { a: { b: [] } }];
        const configs = values.map(value => Object.fromEntries(Object.keys(OptionParsers).map(option => [option, value])));
        for (const config of [{}, ...configs]) {
            const { editor, changes } = await create(config);
            for (const panel of getPanels(editor)) {
                await setExpanded(editor, panel, true);
                const section = panel.querySelector<EditorSection>('.content')!;
                expect(await section.updateComplete).toBe(true);
                expect(section.renderRoot.childElementCount).toBeGreaterThan(0);
            }
            expect(changes).toHaveLength(0);
            editor.remove();
        }
    });

    it('should have only one section open and keep the content of the others', async () => {
        const { editor } = await create({ entity: 'light.test' });
        const [lights, card] = getPanels(editor);
        const isSummaryVisible = (panel: Element) => !panel.querySelector('.summary')!.classList.contains('hidden');
        const lightsContent = lights.querySelector('.content');
        expect(lights.expanded).toBe(true);
        expect(isSummaryVisible(lights)).toBe(false);
        expect(card.querySelector('.content')).toBeNull();
        expect(card.querySelector('.summary')!.textContent!.trim()).toBe('Automatic title, description and icon');

        // a panel inside of the section
        await setExpanded(editor, lightsContent!, false);
        expect(lights.expanded).toBe(true);

        await setExpanded(editor, card, true);
        expect([lights.expanded, card.expanded]).toEqual([false, true]);
        expect([isSummaryVisible(lights), isSummaryVisible(card)]).toEqual([true, false]);
        expect(card.querySelector('.content')).not.toBeNull();
        expect(lights.querySelector('.content')).toBe(lightsContent);
        expect(card.scrollIntoView).toHaveBeenCalled();

        await setExpanded(editor, card, false);
        expect([lights.expanded, card.expanded]).toEqual([false, false]);
    });

    it('should close the other section by its header, so that it is animated', async () => {
        const { editor } = await create({ entity: 'light.test' });
        const [lights, card] = getPanels(editor);
        const header = document.createElement('div');
        header.id = 'summary';
        header.onclick = jest.fn();
        lights.attachShadow({ mode: 'open' }).appendChild(header);
        await setExpanded(editor, card, true);
        expect(header.onclick).toHaveBeenCalledTimes(1);
    });

    it('should create the content of the sections in advance, except the code', async () => {
        jest.useFakeTimers();
        try {
            const { editor } = await create({ entity: 'light.test' });
            jest.runOnlyPendingTimers();
            await editor.updateComplete;
            expect(getPanels(editor).map(panel => !!panel.querySelector('.content'))).toEqual([true, true, true, true, true, true, false]);
        }
        finally {
            jest.useRealTimers();
        }
    });

    it('should keep the code open together with another section', async () => {
        const { editor } = await create({ entity: 'light.test' });
        const panels = getPanels(editor);
        const code = panels[panels.length - 1];
        await setExpanded(editor, code, true);
        await setExpanded(editor, panels[1], true);
        expect(panels.filter(panel => panel.expanded)).toEqual([panels[1], code]);
    });

    it('should show invalid code in the header', async () => {
        const { editor } = await create({ entity: 'light.test' });
        const code = getPanels(editor).pop()!;
        await setExpanded(editor, code, true);
        code.querySelector('.content')!.dispatchEvent(new CustomEvent('code-validity', { detail: { isValid: false } }));
        await editor.updateComplete;
        expect(code.querySelector('.summary')!.textContent!.trim()).toBe('Invalid YAML');
    });

    it('should offer to replace the deprecated options', async () => {
        const { editor, changes } = await create({ entity: 'light.test', hueBorders: false });
        editor.renderRoot.querySelector<HTMLElement>('ha-alert ha-button')!.click();
        await editor.updateComplete;
        expect(changes).toEqual([{ type, entity: 'light.test', hueStyle: { borders: false } }]);
        expect(editor.renderRoot.querySelector('ha-alert')).toBeNull();
    });

    it('should draw the sections again when another card is loaded', async () => {
        const { editor, changes } = await create({ entity: 'light.test' });
        const section = editor.renderRoot.querySelector<EditorSection>('.content')!;
        const config = section.config;
        customElements.define('mushroom-slider', class extends HTMLElement { });
        await new Promise(resolve => setTimeout(resolve));
        expect(section.config).not.toBe(config);
        expect(changes).toHaveLength(0);
    });
});
