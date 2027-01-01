import { EditorConfig } from '../src/editor/editor-config';
import { EditorInteractionsSection } from '../src/editor/section-interactions';
import { editorHass, SectionTester } from './mockup-editor';

const type = 'custom:test';
const scene = 'scene.a';
const create = async (config: Record<string, unknown>) =>
    new ActionsTester(await SectionTester.create<EditorInteractionsSection>(EditorInteractionsSection.ElementName, { type, ...config }, editorHass));
const getSummary = (config: Record<string, unknown>) => EditorInteractionsSection.getSummary(editorHass, new EditorConfig({ type, ...config }));

class ActionsTester {
    public constructor(public readonly section: SectionTester<EditorInteractionsSection>) { }

    private getSelectors() {
        return this.section.findAll<HTMLElement & { label: string, placeholder: string, value: unknown, selector: object }>('ha-selector');
    }

    public getField(label: string) {
        return this.getSelectors().find(s => (s.label ?? s.placeholder) === label)!;
    }

    public get labels() {
        return this.getSelectors().map(s => s.label ?? s.placeholder);
    }

    public getValue(label: string) {
        return this.getField(label).value;
    }

    public async set(label: string, value: unknown) {
        this.getField(label).dispatchEvent(new CustomEvent('value-changed', { detail: { value } }));
        await this.section.update();
        return this.section.changes[this.section.changes.length - 1];
    }
}

const tap = 'tap_action (optional)';
const hold = 'hold_action (optional)';

describe('Editor - Interactions', () => {
    // deprecated options
    beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));

    it('should write a complete action and remove the default one', async () => {
        const tester = await create({});
        expect(tester.labels).toEqual([tap, hold]);
        expect(await tester.set(tap, 'toggle')).toEqual({ type, tap_action: { action: 'toggle' } });
        expect(await tester.set(tap, 'default')).toEqual({ type });
    });

    it('should not write an action until it has all that it needs', async () => {
        const tester = await create({ tap_action: { action: 'toggle' } });
        await tester.set(tap, 'scene');
        expect(tester.section.changes).toHaveLength(0);
        expect(tester.section.findAll('.warning')).toHaveLength(1);
        expect(await tester.set('Scene', scene)).toEqual({ type, tap_action: { action: 'scene', scene } });
        expect(tester.section.findAll('.warning')).toHaveLength(0);

        // the last complete action stays
        await tester.set('Scene', undefined);
        expect(tester.section.changes).toHaveLength(1);
        expect(tester.section.findAll('.warning')).toHaveLength(1);
    });

    it('should keep the unknown settings while the action is the same', async () => {
        const tester = await create({ tap_action: { action: 'more-info', confirmation: true } });
        expect(await tester.set('Entity', 'light.a')).toEqual({ type, tap_action: { action: 'more-info', confirmation: true, entity: 'light.a' } });
        expect(await tester.set('Entity', undefined)).toEqual({ type, tap_action: { action: 'more-info', confirmation: true } });
        expect(await tester.set(tap, 'none')).toEqual({ type, tap_action: { action: 'none' } });
    });

    it('should add the other interactions from the menu', async () => {
        const tester = await create({});
        const menu = tester.section.findAll('ha-dropdown')[0];
        expect(menu.querySelectorAll('ha-dropdown-item')).toHaveLength(7);
        menu.dispatchEvent(new CustomEvent('wa-select', { detail: { item: { value: 'off_tap_action' } } }));
        await tester.section.update();
        expect(tester.labels).toEqual([tap, hold, 'tap_action (all lights off)']);
        expect(await tester.set('tap_action (all lights off)', 'turn-on')).toEqual({ type, off_tap_action: { action: 'turn-on' } });
        await tester.set('tap_action (all lights off)', 'default');
        expect(tester.labels).toHaveLength(3);
    });

    it('should show the deprecated options and replace them by a change', async () => {
        const tester = await create({ offClickAction: 'scene', offClickData: scene, onClickAction: 'default', title: 'T' });
        expect(tester.labels).toEqual([tap, hold, 'tap_action (all lights off)', 'Scene']);
        expect(tester.getValue('Scene')).toBe(scene);
        const config = await tester.set('tap_action (all lights off)', 'toggle');
        expect(Object.entries(config)).toEqual([['type', type], ['off_tap_action', { action: 'toggle' }], ['onClickAction', 'default'], ['title', 'T']]);
    });

    it('should describe the settings', () => {
        expect(getSummary({})).toEqual(['Tap: Hue Screen', 'Hold: more-info']);
        expect(getSummary({ tap_action: { action: 'scene', scene }, hold_action: 'x', offHoldAction: 'turn-on' }))
            .toEqual(['Tap: Scene (a)', 'Hold: more-info', 'Hold (all lights off): Turn on']);
    });

    it('should write the settings of the actions of Home Assistant', async () => {
        const tester = await create({ tap_action: { action: 'toggle' } });
        await tester.set(tap, 'navigate');
        expect(await tester.set('navigation_path', '/x')).toEqual({ type, tap_action: { action: 'navigate', navigation_path: '/x' } });
        await tester.set(tap, 'url');
        expect(await tester.set('url_path', 'https://x')).toEqual({ type, tap_action: { action: 'url', url_path: 'https://x' } });
        expect(await tester.set(tap, 'assist')).toEqual({ type, tap_action: { action: 'assist' } });

        const toggle = tester.section.findAll<HTMLInputElement>('ha-switch')[0];
        for (const [checked, expected] of [[true, { action: 'assist', start_listening: true }], [false, { action: 'assist' }]] as const) {
            toggle.checked = checked;
            toggle.dispatchEvent(new Event('change'));
            await tester.section.update();
            expect(tester.section.changes[tester.section.changes.length - 1].tap_action).toEqual(expected);
        }
    });

    it('should keep an action that can be set only in YAML', async () => {
        const tester = await create({ tap_action: { action: 'fire-dom-event', x: 1 } });
        expect(tester.getValue(tap)).toBe('fire-dom-event');
        expect(tester.section.changes).toHaveLength(0);
    });

    it('should load the service control and rewrite the old names of its options', async () => {
        type ServiceControl = HTMLElement & { value: unknown };
        const target = { entity_id: 'light.a' };
        const tester = await create({ tap_action: { action: 'call-service', service: 'light.toggle', service_data: { x: 1 }, target } });
        expect(tester.section.findAll('ha-service-control')).toHaveLength(0);

        customElements.define('ha-service-control', class extends HTMLElement { });
        await tester.section.update();
        const control = tester.section.findAll<ServiceControl>('ha-service-control')[0];
        expect(control.value).toEqual({ action: 'light.toggle', data: { x: 1 }, target });

        control.dispatchEvent(new CustomEvent('value-changed', { detail: { value: { action: 'light.turn_on', data: { x: 2 }, target } } }));
        await tester.section.update();
        expect(tester.section.changes).toEqual([{ type, tap_action: { action: 'perform-action', perform_action: 'light.turn_on', data: { x: 2 }, target } }]);
    });

    it('should keep the settings when the saved action is chosen again', async () => {
        const action = { action: 'more-info', entity: 'light.a', confirmation: true };
        const tester = await create({ tap_action: action });
        await tester.set(tap, 'scene');
        await tester.set(tap, 'more-info');
        expect(tester.section.changes).toHaveLength(0);
        expect(tester.getValue('Entity')).toBe('light.a');
    });

    it.each([
        ['without settings', { action: 'toggle' }],
        ['with another field', { action: 'navigate', navigation_path: '/x' }]
    ])('should keep the field of a chosen action while its first value is being written (saved action %s)', async (_, saved) => {
        const tester = await create({ tap_action: saved });
        await tester.set(tap, 'url');
        const field = tester.getField('url_path');

        // every selector the field gets, the one of the saved action would take the focus from the user
        const selectors: string[] = [];
        let selector = field.selector;
        Object.defineProperty(field, 'selector', {
            get: () => selector,
            set: (value: object) => {
                selector = value;
                selectors.push(Object.keys(value)[0]);
            }
        });

        expect(await tester.set('url_path', 'h')).toEqual({ type, tap_action: { action: 'url', url_path: 'h' } });
        expect(tester.section.changes).toHaveLength(1);
        expect(field.isConnected).toBe(true);
        expect(new Set(selectors)).toEqual(new Set(['text']));
        expect(tester.section.findAll('.warning')).toHaveLength(0);
    });

    it('should not warn about a cleared setting that was chosen again', async () => {
        const tester = await create({ tap_action: { action: 'scene', scene } });
        await tester.set('Scene', undefined);
        expect(tester.section.findAll('.warning')).toHaveLength(1);
        await tester.set('Scene', scene);
        expect(tester.section.findAll('.warning')).toHaveLength(0);
        expect(tester.getValue('Scene')).toBe(scene);

        // the action chosen here is the saved one, it must not hide a change made elsewhere (the YAML code)
        const { section } = tester.section;
        section.config = new EditorConfig(section.config.with('tap_action', { action: 'scene', scene: 'scene.b' }));
        await tester.section.update();
        expect(tester.getValue('Scene')).toBe('scene.b');
        section.config = new EditorConfig(section.config.with('tap_action', undefined));
        await tester.section.update();
        expect(tester.getValue(tap)).toBe('default');
        expect(tester.section.findAll('.warning')).toHaveLength(0);
    });

    describe('default data of the service control', () => {
        type ServiceControl = HTMLElement & { value: unknown };
        const getValue = (tester: Awaited<ReturnType<typeof create>>) => tester.section.findAll<ServiceControl>('ha-service-control')[0].value;

        beforeAll(() => {
            if (!customElements.get('ha-service-control')) {
                customElements.define('ha-service-control', class extends HTMLElement { });
            }
        });

        it('should be filled in only after a change made in the field', async () => {
            const tester = await create({ tap_action: { action: 'perform-action', perform_action: 'light.toggle' } });
            expect(getValue(tester)).toEqual({ action: 'light.toggle', data: {} });

            tester.section.findAll('ha-service-control')[0]
                .dispatchEvent(new CustomEvent('value-changed', { detail: { value: { action: 'light.turn_on' } } }));
            await tester.section.update();
            expect(getValue(tester)).toStrictEqual({ action: 'light.turn_on', target: undefined });

            // the YAML code
            const { section } = tester.section;
            section.config = new EditorConfig(section.config.with('tap_action', { action: 'perform-action', perform_action: 'light.turn_off' }));
            await tester.section.update();
            expect(getValue(tester)).toEqual({ action: 'light.turn_off', data: {} });
        });
    });
});
