import { LovelaceCardConfig } from '../src/ha/data/lovelace/config/card';
import { HomeAssistant } from '../src/ha/types';
import { HueLikeLightCard } from '../src/hue-like-light-card';
import { HueLikeLightCardEditor } from '../src/editor/card-editor';
import './mockup-ha-elements';
import './mockup-editor';
import { hassMockup } from './mockup-hass-states';

const type = 'custom:test';

const create = async (config: Record<string, unknown>) => {
    const editor = HueLikeLightCard.getConfigElement() as HueLikeLightCardEditor;
    const changes: LovelaceCardConfig[] = [];
    editor.addEventListener('config-changed', ev => changes.push((ev as unknown as { detail: { config: LovelaceCardConfig } }).detail.config));
    editor.hass = { ...hassMockup, language: 'en' } as HomeAssistant;
    editor.setConfig({ type, ...config });
    document.body.appendChild(editor);
    await editor.updateComplete;
    return { editor, changes };
};

describe('HueLikeLightCardEditor', () => {
    it('should send the change to Home Assistant as a new config', async () => {
        const { editor, changes } = await create({ entity: 'light.test', unknown: 1 });
        const config = { type, entity: 'light.test' };
        editor.renderRoot.querySelector('ha-expansion-panel > :last-child')!.dispatchEvent(new CustomEvent('editor-change', { detail: { config } }));

        expect(changes).toEqual([config]);
        expect(changes[0]).not.toBe(config);
    });

    it('should not fail and not change the config for any content', async () => {
        for (const config of [{}, { entity: 5, entities: [null, 5, {}], slider: [], scenes: {}, tap_action: 'x', title: {} }]) {
            const { editor, changes } = await create(config);
            expect(editor.renderRoot.querySelector('ha-expansion-panel')).not.toBeNull();
            expect(changes).toHaveLength(0);
        }
    });

    it('should show the summary only in a collapsed section and keep its content', async () => {
        const { editor } = await create({ entity: 'light.test' });
        const panel = editor.renderRoot.querySelector('ha-expansion-panel')!;
        const content = panel.lastElementChild;
        const summary = panel.querySelector('.summary')!;
        const setExpanded = async (expanded: boolean, target: Element = panel) => {
            for (const name of ['expanded-will-change', 'expanded-changed']) {
                target.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: { expanded } }));
            }
            await editor.updateComplete;
        };
        expect(summary.classList.contains('hidden')).toBe(true);

        // a panel inside of the section
        await setExpanded(false, content!);
        expect(summary.classList.contains('hidden')).toBe(true);

        await setExpanded(false);
        expect(summary.classList.contains('hidden')).toBe(false);
        expect(summary.textContent!.trim()).toBe('Automatic title, description and icon');
        expect(panel.lastElementChild).toBe(content);
    });
});
