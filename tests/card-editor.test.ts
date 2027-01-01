import { HomeAssistant } from '../src/ha/types';
import { HueDialogLightTile } from '../src/controls/dialog-light-tile';
import { HueColorTempPicker } from '../src/controls/color-temp-picker';
import { HueLightDetail } from '../src/controls/light-detail';
import { HueScreenPreview } from '../src/controls/hue-screen-preview';
import { LovelaceCardConfig } from '../src/ha/data/lovelace/config/card';
import { Action, noop } from '../src/types/functions';
import { HueLikeLightCard } from '../src/hue-like-light-card';
import { EditorSection } from '../src/editor/editor-section';
import { OptionParsers } from '../src/editor/option-parsers';
import { EditorState } from '../src/editor/editor-state';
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

    it('should show the Hue Screen in the preview while its section is open', async () => {
        jest.spyOn(HueColorTempPicker.prototype as unknown as { drawWheel: Action }, 'drawWheel').mockImplementation(noop); // no canvas in jsdom
        const createCard = (config: Record<string, unknown>, hostName = 'hui-dialog-edit-card') => {
            const card = new HueLikeLightCard();
            card.setConfig({ type, scenes: [], ...config });
            card.hass = { ...editorHass, themes: { default_theme: 'default', themes: {} } } as HomeAssistant;
            const host = document.createElement(hostName);
            host.attachShadow({ mode: 'open' }).appendChild(card);
            document.body.appendChild(host);
            return card;
        };
        const cards = [createCard({ entity: 'light.test' }), createCard({ entity: 'light.test', title: 'Other' }), createCard({ entity: 'light.test' }, 'hui-view')];
        const getPreviews = async () => {
            await Promise.all(cards.map(card => card.updateComplete));
            return cards.map(card => card.renderRoot.querySelector<HueScreenPreview>(HueScreenPreview.ElementName));
        };

        const { editor } = await create({ scenes: [], entity: 'light.test' });
        expect(await getPreviews()).toEqual([null, null, null]);

        const panel = getPanels(editor).find(p => p.id === 'hue-screen')!;
        await setExpanded(editor, panel, true);
        const previews = await getPreviews();
        expect(previews.map(preview => preview != null)).toEqual([true, false, false]);

        const loading = createCard({ entity: 'light.test', scenes: undefined }); // the scenes have to be loaded
        EditorState.set({ type, entity: 'light.test' }, true);
        await loading.updateComplete;
        expect(loading.renderRoot.querySelector('.preview-caption + div')).not.toBeNull();

        const getCaption = async (config: Record<string, unknown>) => {
            const card = createCard({ entity: 'light.test', ...config });
            EditorState.set({ type, scenes: [], entity: 'light.test', ...config }, true);
            await card.updateComplete;
            return card.renderRoot.querySelector('.preview-caption')!.textContent;
        };
        expect(await getCaption({})).toContain('opens by tapping');
        expect(await getCaption({ off_tap_action: { action: 'toggle' } })).toBe('Preview of the Hue Screen');
        expect(await getCaption({ isVisible: false })).toBe('Preview of the Hue Screen');

        await previews[0]!.updateComplete;
        const root = previews[0]!.renderRoot;
        expect(root.querySelector('ha-dialog, ha-icon-button')).toBeNull();
        expect(root.querySelector('.surface > .hue-heading ha-switch')).not.toBeNull();
        const light = root.querySelector<HueDialogLightTile>(HueDialogLightTile.ElementName)!;
        await light.updateComplete;
        const historyLength = window.history.length;
        const detail = root.querySelector<HueLightDetail>(HueLightDetail.ElementName)!;
        await detail.updateComplete;
        light['tileClicked']();
        await previews[0]!.updateComplete;
        expect(light.isSelected).toBe(true);
        expect(detail.style.display).toBe('');
        detail.classList.add('visible'); // the animation starts later
        detail.hide();
        await previews[0]!.updateComplete;
        expect(light.isSelected).toBe(false);
        expect(window.history).toHaveLength(historyLength);

        // moved in the page
        const preview = previews[0]!;
        const isRegistered = () => preview['_elementId'] in preview['_ctrl']['_propertyChangedCallbacks'];
        const { host } = cards[0].getRootNode() as ShadowRoot;
        expect(isRegistered()).toBe(true);
        host.remove();
        expect(isRegistered()).toBe(false);
        document.body.appendChild(host);
        await preview.updateComplete;
        expect(isRegistered()).toBe(true);
        expect(preview.renderRoot.querySelectorAll(HueLightDetail.ElementName)).toHaveLength(1);

        editor.remove();
        expect(await getPreviews()).toEqual([null, null, null]);
        document.body.innerHTML = '';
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
