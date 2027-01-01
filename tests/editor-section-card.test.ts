import { EditorConfig } from '../src/editor/editor-config';
import { EditorCardSection } from '../src/editor/section-card';
import { HomeAssistant } from '../src/ha/types';
import { SectionTester } from './mockup-editor';
import { hassMockup } from './mockup-hass-states';

const type = 'custom:test';
const entity = 'light.test';

const create = (config: Record<string, unknown>) => SectionTester.create<EditorCardSection>(EditorCardSection.ElementName, { type, ...config });
const getSummary = (config: Record<string, unknown>) =>
    EditorCardSection.getSummary({ ...hassMockup, language: 'en' } as HomeAssistant, new EditorConfig({ type, ...config }));

describe('Editor - Card', () => {
    it('should show the current content of the card as placeholders', async () => {
        const tester = await create({ entity });

        expect(tester.getField('editor.option.title').value).toBeUndefined();
        expect(tester.getField('editor.option.title').placeholder).toBe('Test Light');
        expect(tester.getField('editor.option.description').placeholder).toBe('All lights are on');
        expect(tester.getField('editor.option.icon')).toMatchObject({ selector: { icon: { placeholder: 'mdi:television-ambient-light' } } });
        expect(tester.changes).toHaveLength(0);
    });

    it('should describe the templates of the texts', async () => {
        const helper = (await create({ entity })).root.querySelector('ha-input-helper-text')!;
        expect(helper.textContent).toContain('%s is the number of lit lights');
        expect(helper.querySelector('a')!.href).toMatch(/#text-template$/);
    });

    it('should show placeholders without lights', async () => {
        const tester = await create({});
        expect(tester.getField('editor.option.title').placeholder).toBe('Automatic');
    });

    it('should write and remove the title', async () => {
        const tester = await create({ entity });
        expect(await tester.setField('editor.option.title', 'Lounge')).toEqual({ type, entity, title: 'Lounge' });
        expect(await tester.setField('editor.option.title', undefined)).toEqual({ type, entity });
    });

    it('should hide and show the description', async () => {
        const tester = await create({ entity, description: 'Own' });
        expect(await tester.toggle('editor.option.description.show')).toEqual({ type, entity, description: false });
        expect(tester.getField('editor.option.description')).toMatchObject({ disabled: true, placeholder: 'Hidden' });
        expect(await tester.toggle('editor.option.description.show')).toEqual({ type, entity });
        expect(tester.getField('editor.option.description').disabled).toBe(false);
    });

    it('should write the size of the icon as a number or a name', async () => {
        const tester = await create({ entity });
        expect(tester.getField('editor.option.iconSize').value).toBe('Original (default)');
        expect(await tester.setField('editor.option.iconSize', '1,5')).toEqual({ type, entity, iconSize: 1.5 });
        expect(tester.getField('editor.option.iconSize').value).toBe('1.5');
        expect(await tester.setField('editor.option.iconSize', 'Big')).toEqual({ type, entity, iconSize: 'big' });

        // the input of HA keeps the refused value, so it has to be created again
        const field = tester.getField('editor.option.iconSize');
        expect(await tester.setField('editor.option.iconSize', 'huge')).toEqual({ type, entity, iconSize: 'big' });
        expect(tester.getField('editor.option.iconSize')).not.toBe(field);
        expect(tester.getField('editor.option.iconSize').value).toBe('Big');

        expect(await tester.setField('editor.option.iconSize', 'Original (default)')).toEqual({ type, entity });
        expect(tester.changes).toHaveLength(3);

        const defaultField = tester.getField('editor.option.iconSize');
        await tester.setField('editor.option.iconSize', undefined);
        expect(tester.getField('editor.option.iconSize')).not.toBe(defaultField);
    });

    it('should not write defaults', async () => {
        const tester = await create({ entity, allowZero: true, liveUpdate: false, slider: 'none' });
        expect(tester.findToggle('editor.option.allowZero')!.disabled).toBe(true);
        await tester.setField('editor.option.slider', 'default');
        expect(tester.findToggle('editor.option.allowZero')!.disabled).toBe(false);
        await tester.toggle('editor.option.allowZero');
        expect(await tester.toggle('editor.option.liveUpdate')).toEqual({ type, entity });
        expect(await tester.toggle('editor.option.liveUpdate')).toEqual({ type, entity, liveUpdate: false });
    });

    it('should show defaults for invalid values and replace them by a change', async () => {
        const tester = await create({ entity, slider: 'round', iconSize: 'huge', title: { a: 1 } });
        expect(tester.getField('editor.option.slider').value).toBe('default');
        expect(tester.getField('editor.option.iconSize').value).toBe('Original (default)');
        expect(tester.getField('editor.option.title').value).toBeUndefined();
        expect(await tester.setField('editor.option.slider', 'none')).toEqual({ type, entity, slider: 'none', iconSize: 'huge', title: { a: 1 } });
    });

    it('should remove the unavailable Mushroom slider', async () => {
        const tester = await create({ entity, slider: 'mushroom' });
        tester.root.querySelector('ha-alert ha-button')!.dispatchEvent(new Event('click'));
        expect(tester.changes).toEqual([{ type, entity }]);
    });

    it('should offer Mushroom only when it is on the page', async () => {
        const tester = await create({ entity, slider: 'mushroom' });
        const getOptions = () => (tester.getField('editor.option.slider') as unknown as { selector: { button_toggle: { options: { value: string }[] } } }).selector.button_toggle.options.map(o => o.value);

        expect(getOptions()).toEqual(['default', 'none']);
        expect(tester.getField('editor.option.slider').value).toBe('default');
        expect(tester.root.querySelector('ha-alert')).not.toBeNull();

        customElements.define('mushroom-slider', class extends HTMLElement { });
        tester.section.config = new EditorConfig(tester.section.config.plain);
        await tester.update();
        expect(getOptions()).toEqual(['default', 'mushroom', 'none']);
        expect(tester.getField('editor.option.slider').value).toBe('mushroom');
        expect(tester.root.querySelector('ha-alert')).toBeNull();
        expect(tester.changes).toHaveLength(0);
    });

    it('should describe the settings', () => {
        expect(getSummary({ entity, slider: 'round', iconSize: 'original' })).toEqual(['Automatic title, description and icon']);
        expect(getSummary({ title: 'Lounge', description: false, icon: 'mdi:sofa', iconSize: 0.5, infoEntity: 'sensor.other_sens', slider: 'none', allowZero: true, liveUpdate: false }))
            .toEqual(['“Lounge”', 'No description', 'Own icon', 'Icon size: 0.5', 'Info: My other sensor', 'No slider', 'No live updates']);
        expect(getSummary({ description: 'Own', iconSize: 'big', slider: 'mushroom' })).toEqual(['Own description', 'Big icon', 'Mushroom slider']);
        expect(getSummary({ iconSize: 'small', allowZero: true })).toEqual(['Small icon', 'Slider turns on/off']);
    });
});
