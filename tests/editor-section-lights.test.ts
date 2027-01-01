import { EditorConfig } from '../src/editor/editor-config';
import { EditorLightList } from '../src/editor/editor-light-list';
import { EditorLightsSection } from '../src/editor/section-lights';
import { HomeAssistant } from '../src/ha/types';
import { SectionTester } from './mockup-editor';
import { hassMockup } from './mockup-hass-states';

const type = 'custom:test';
const [a, b, c] = ['light.a', 'light.b', 'light.c'];
const hass = {
    ...hassMockup,
    language: 'en',
    areas: { living_room: { area_id: 'living_room', name: 'Living room' } },
    floors: {}
} as unknown as HomeAssistant;

const create = (config: Record<string, unknown>) => SectionTester.create<EditorLightsSection>(EditorLightsSection.ElementName, { type, ...config }, hass);
const getSummary = (config: Record<string, unknown>) => EditorLightsSection.getSummary(hass, new EditorConfig({ type, ...config }));

/** The list of lights in the section. */
class ListTester {
    public constructor(private readonly _section: SectionTester<EditorLightsSection>) { }

    public get root() {
        return this._section.root.querySelector<EditorLightList>(EditorLightList.ElementName)!.renderRoot as ShadowRoot;
    }

    public get rows() {
        return [...this.root.querySelectorAll('.item')];
    }

    public getNames() {
        return this.rows.map(row => row.querySelector('.name > div')!.textContent);
    }

    /** The last change of the config by the action in the list. */
    public async do(action: () => void) {
        const count = this._section.changes.length;
        action();
        await this._section.update();
        await this._section.update();
        return this._section.changes.length > count ? this._section.changes[this._section.changes.length - 1] : undefined;
    }

    public add(entity: string) {
        return this.do(() => this.dispatchValue('Add a light or switch', entity));
    }

    public setValue(label: string, value: unknown) {
        return this.do(() => this.dispatchValue(label, value));
    }

    public clickButton(index: number, label: 'Edit' | 'Close' | 'Remove') {
        return this.do(() => this.rows[index].querySelector<HTMLElement>(`ha-icon-button[title^=${label}]`)!.click());
    }

    public move(oldIndex: number, newIndex: number) {
        return this.do(() => this.root.querySelector('ha-sortable')!.dispatchEvent(new CustomEvent('item-moved', { detail: { oldIndex, newIndex } })));
    }

    public getField(label: string) {
        return [...this.root.querySelectorAll<HTMLElement & { label: string, placeholder: string }>('ha-selector')].find(e => (e.label ?? e.placeholder) === label);
    }

    private dispatchValue(label: string, value: unknown) {
        this.getField(label)!.dispatchEvent(new CustomEvent('value-changed', { detail: { value } }));
    }
}

const createList = async (config: Record<string, unknown>) => new ListTester(await create(config));

describe('Editor - Lights', () => {
    it('should show the area set by its name and not change it', async () => {
        const tester = await create({ area: 'Living room' });
        expect(tester.getField('editor.option.area').value).toBe('living_room');
        expect(tester.changes).toHaveLength(0);
        expect(await tester.setField('editor.option.floor', 'first')).toEqual({ type, area: 'Living room', floor: 'first' });
        expect(await tester.setField('editor.option.area', undefined)).toEqual({ type, floor: 'first' });
    });

    it('should warn when there are no lights', async () => {
        const tester = await create({ entities: [] });
        expect(tester.root.querySelector('ha-alert')).not.toBeNull();
        await tester.setField('editor.option.label', 'x');
        expect(tester.root.querySelector('ha-alert')).toBeNull();
    });

    it('should show the real state of the toggles', async () => {
        const tester = await create({ entity: a });
        expect(tester.findToggle('editor.option.expandGroups')!.checked).toBe(false);
        expect(await tester.toggle('editor.option.expandGroups')).toEqual({ type, entity: a, expandGroups: true });
        expect(await tester.toggle('editor.option.expandGroups')).toEqual({ type, entity: a });
    });

    it('should hide the settings of a hidden switch only when they are not set', async () => {
        const tester = await create({ entity: a, groupEntity: 'light.group' });
        expect(tester.findField('editor.option.switchOnScene')).toBeDefined();
        await tester.toggle('editor.option.showSwitch');
        expect(tester.findField('editor.option.switchOnScene')).toBeUndefined();
        expect(tester.getField('editor.option.groupEntity').value).toBe('light.group');
        expect(await tester.setField('editor.option.groupEntity', undefined)).toEqual({ type, entity: a, showSwitch: false });
        expect(tester.findField('editor.option.groupEntity')).toBeUndefined();
    });

    describe('list', () => {
        it('should write the first light as entity and more lights as entities', async () => {
            const list = await createList({ title: 'T' });
            expect(await list.add(a)).toEqual({ type, title: 'T', entity: a });
            const config = await list.add(b);
            expect(Object.entries(config!)).toEqual([['type', type], ['title', 'T'], ['entities', [a, b]]]);
            expect(await list.clickButton(0, 'Remove')).toEqual({ type, title: 'T', entities: [b] });
            expect(await list.clickButton(0, 'Remove')).toEqual({ type, title: 'T' });
        });

        it('should show entity and entities together', async () => {
            const list = await createList({ entity: a, entities: [b, { entity: c, title: 'Lamp', x: 1 }] });
            expect(list.getNames()).toEqual(['a', 'b', 'Lamp']);
            expect(await list.move(2, 0)).toEqual({ type, entities: [{ entity: c, title: 'Lamp', x: 1 }, a, b] });
        });

        it('should write the settings of a light only while there are some', async () => {
            const list = await createList({ entity: a, title: 'Card' });
            await list.clickButton(0, 'Edit');
            expect(await list.setValue('Title', 'Lamp')).toEqual({ type, entities: [{ entity: a, title: 'Lamp' }], title: 'Card' });
            expect(await list.setValue('Icon', 'mdi:lamp')).toEqual({ type, entities: [{ entity: a, title: 'Lamp', icon: 'mdi:lamp' }], title: 'Card' });
            await list.setValue('Title', '');
            expect(await list.setValue('Icon', undefined)).toEqual({ type, entities: [a], title: 'Card' });
        });

        it('should keep the settings opened at the same light', async () => {
            const list = await createList({ entities: [a, b, c] });
            const getOpen = () => list.rows.findIndex(row => row.querySelector('.details'));
            await list.clickButton(1, 'Edit');
            await list.move(0, 2);
            expect(getOpen()).toBe(0);
            await list.move(0, 1);
            expect(getOpen()).toBe(1);
            await list.clickButton(0, 'Remove');
            expect(getOpen()).toBe(0);
            await list.clickButton(0, 'Remove');
            expect(getOpen()).toBe(-1);
        });

        it('should not offer a light that is already in the list', async () => {
            const list = await createList({ entities: [a, { entity: b }] });
            expect(list.getField('Add a light or switch')).toMatchObject({ selector: { entity: { exclude_entities: [a, b] } } });
        });

        it('should name the item in its buttons', async () => {
            const list = await createList({ entities: [{ entity: a, title: 'Lamp' }, 'sensor.x'] });
            const getTitles = () => [...list.root.querySelectorAll<HTMLElement>('ha-icon-button')].map(e => e.title);
            expect(getTitles()).toEqual(['Edit Lamp', 'Remove Lamp', 'Remove "sensor.x"']);
            await list.clickButton(0, 'Edit');
            expect(getTitles()[0]).toBe('Close Lamp');
        });

        it('should allow only to remove an invalid item', async () => {
            const invalid = [null, 5, {}, 'sensor.x'];
            const list = await createList({ entities: [...invalid, a] });
            expect(list.getNames()).toEqual([...invalid.map(() => 'Invalid item'), 'a']);
            expect(list.root.querySelectorAll('ha-icon-button[title^=Edit]')).toHaveLength(1);
            expect(await list.add(b)).toEqual({ type, entities: [...invalid, a, b] });
            expect(await list.clickButton(1, 'Remove')).toEqual({ type, entities: [null, {}, 'sensor.x', a, b] });
        });
    });

    it('should describe the settings', () => {
        expect(getSummary({ title: 'T', entities: [] })).toEqual([{ warning: 'No lights selected' }]);
        expect(getSummary({ entities: [a, null, b, c, 'light.d'] })).toEqual(['a, b +2']);
        expect(getSummary({ area: 'Living room', floor: 'first', label: 'x', entity: 'light.test', expandGroups: true, showSwitch: false, groupEntity: a, switchOnScene: 'scene.s' }))
            .toEqual(['Living room', 'first', 'Label: x', 'Test Light', 'Groups expanded', 'No switch', 'Group entity: a', 'Switch-on scene: s']);
    });

    it('should keep the settings opened at the same light also after a change elsewhere', async () => {
        const section = await create({ entities: [a, b] });
        const list = new ListTester(section);
        await list.clickButton(1, 'Edit');
        const getOpen = () => list.rows.findIndex(row => row.querySelector('.details'));
        for (const [entities, index] of [[[b, c], 0], [[c], -1]] as const) {
            section.section.config = new EditorConfig({ type, entities });
            await section.update();
            expect(getOpen()).toBe(index);
        }
    });
});
