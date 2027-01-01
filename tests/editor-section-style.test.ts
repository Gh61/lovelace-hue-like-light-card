import { EditorConfig } from '../src/editor/editor-config';
import { EditorStyleSection } from '../src/editor/section-style';
import { HomeAssistant } from '../src/ha/types';
import { editorHass, SectionTester } from './mockup-editor';

const type = 'custom:test';
const hass = { ...editorHass, themes: { themes: { Midnight: {}, Day: {} } } } as unknown as HomeAssistant;
const create = (config: Record<string, unknown>) => SectionTester.create<EditorStyleSection>(EditorStyleSection.ElementName, { type, ...config }, hass);
const getSummary = (config: Record<string, unknown>) => EditorStyleSection.getSummary(hass, new EditorConfig({ type, ...config }));

describe('Editor - Style and colors', () => {
    // deprecated options
    beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));

    describe('hue style', () => {
        it('should write only what differs from the default', async () => {
            const tester = await create({});
            expect(tester.getField('editor.option.hueStyle').value).toBe('hue');
            expect(await tester.setField('editor.option.hueStyle', 'theme')).toEqual({ type, hueStyle: false });
            expect(await tester.setField('editor.option.hueStyle', 'hue')).toEqual({ type });
        });

        it('should write the custom style after a part is switched', async () => {
            const tester = await create({});
            await tester.setField('editor.option.hueStyle', 'custom');
            expect(tester.changes).toHaveLength(0);
            expect(await tester.toggle('editor.hueStylePart.controls')).toEqual({ type, hueStyle: { controls: false } });
            expect(await tester.toggle('editor.hueStylePart.controls')).toEqual({ type });
            expect(tester.getField('editor.option.hueStyle').value).toBe('custom');
        });

        it('should keep the format of the list', async () => {
            const tester = await create({ hueStyle: ['borders', 'colors'] });
            expect(tester.findToggle('editor.hueStylePart.controls')!.checked).toBe(false);
            expect(await tester.toggle('editor.hueStylePart.colors')).toEqual({ type, hueStyle: ['borders'] });
            expect(await tester.toggle('editor.hueStylePart.borders')).toEqual({ type, hueStyle: false });
        });

        it('should show the deprecated options and replace them by a change', async () => {
            const tester = await create({ hueBorders: false, title: 'T' });
            expect(tester.getField('editor.option.hueStyle').value).toBe('custom');
            const config = await tester.toggle('editor.hueStylePart.colors');
            expect(Object.entries(config)).toEqual([['type', type], ['hueStyle', { borders: false, colors: false }], ['title', 'T']]);
        });

        it('should cross out where the Hue colors are replaced by own colors', async () => {
            const getHelper = async (config: Record<string, unknown>) => {
                const tester = await create({ hueStyle: { controls: false }, ...config });
                const helper = tester.findToggle('editor.hueStylePart.colors')!.querySelector('.helper')!;
                return [helper.textContent, ...[...helper.querySelectorAll('s')].map(s => s.textContent)];
            };
            const all = 'For lights off, Hue Screen background, tiles';
            expect(await getHelper({})).toEqual([all]);
            expect(await getHelper({ offColor: 'red' })).toEqual([all, 'lights off']);
            expect(await getHelper({ offColor: 'red', hueScreenBgColor: 'red' })).toEqual([all, 'lights off', 'Hue Screen background']);
            expect(await getHelper({ hueScreenStyle: true })).toEqual(['For lights off']);
        });
    });

    describe('colors', () => {
        it('should write a named color as the color of the theme', async () => {
            const tester = await create({});
            expect(await tester.setField('editor.option.offColor', '#123456')).toEqual({ type, offColor: '#123456' });
            expect(await tester.setField('editor.option.offColor', 'theme-color')).toEqual({ type, offColor: 'theme-color' });
            expect(await tester.setField('editor.option.offColor', undefined)).toEqual({ type });
            expect(await tester.setField('editor.option.defaultColor', 'cold')).toEqual({ type, defaultColor: 'cold' });
        });

        it('should refuse a color that the card does not know', async () => {
            const tester = await create({ offColor: 'red' });
            await tester.setField('editor.option.offColor', 'nonsense');
            await tester.setField('editor.option.offColor', 'oklch(0.7 0.1 50)');
            expect(tester.changes).toHaveLength(0);
            expect(tester.getField('editor.option.offColor').value).toBe('red');
        });

        it('should write any color from the picker of the browser', async () => {
            const tester = await create({});
            const picker = tester.findAll<HTMLInputElement>('input[type=color]')[0];
            picker.value = '#aabbcc';
            picker.dispatchEvent(new Event('change'));
            await tester.update();
            expect(tester.changes).toEqual([{ type, offColor: '#aabbcc' }]);
        });
    });

    it('should offer the themes and keep a theme that does not exist', async () => {
        const tester = await create({ theme: 'Removed' });
        const { options } = (tester.getField('editor.option.theme') as unknown as { selector: { select: { options: { value: string }[] } } }).selector.select;
        expect(options.map(o => o.value)).toEqual(['default', 'Day', 'Midnight', 'Removed']);
        expect(await tester.setField('editor.option.theme', 'Day')).toEqual({ type, theme: 'Day' });
        expect(await tester.setField('editor.option.theme', 'default')).toEqual({ type });
    });

    it('should describe the settings', () => {
        expect(getSummary({})).toEqual(['Hue App look']);
        expect(getSummary({ hueStyle: false, theme: 'default', defaultColor: 'warm' })).toEqual(['Look from the theme']);
        expect(getSummary({ offShadow: false, theme: 'Day' })).toEqual(['Hue App look, from theme: off shadow', 'Theme: Day']);
        expect(getSummary({ offColor: 'red' })).toHaveLength(2);
    });
});
