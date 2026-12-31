import { EditorConfig } from '../src/editor/editor-config';
import { EditorCopy } from '../src/editor/editor-copy';
import { EditorAdvancedSection } from '../src/editor/section-advanced';
import { Consts } from '../src/types/consts';
import { editorHass, SectionTester } from './mockup-editor';

const type = 'custom:test';
const create = (config: Record<string, unknown>) => SectionTester.create<EditorAdvancedSection>(EditorAdvancedSection.ElementName, { type, ...config });
const getSummary = (config: Record<string, unknown>) => EditorAdvancedSection.getSummary(editorHass, new EditorConfig({ type, ...config }));

describe('Editor - Advanced', () => {
    it('should warn about a hidden card without ID', async () => {
        const tester = await create({});
        expect(await tester.toggle('editor.isVisible')).toEqual({ type, isVisible: false });
        expect(tester.findAll('ha-alert')).toHaveLength(1);
        await tester.setField('editor.apiId', 'room');
        expect(tester.findAll('ha-alert')).toHaveLength(0);
    });

    it('should show how to open the Hue Screen by the ID', async () => {
        const tester = await create({ apiId: 'room1' });
        const hash = `#${Consts.ApiProviderName}:room1_openHueScreen`;
        expect(tester.findAll<EditorCopy>(EditorCopy.ElementName).map(e => e.code)).toEqual([hash, 'http://localhost/' + hash]);
        expect(tester.findAll('.warning')).toHaveLength(0);

        await tester.setField('editor.apiId', 'můj pokoj');
        expect(tester.findAll('.warning')).toHaveLength(1);
        expect(await tester.setField('editor.apiId', '')).toEqual({ type });
        expect(tester.findAll(EditorCopy.ElementName)).toHaveLength(0);
    });

    it('should offer card-mod only when it is available', async () => {
        const config = { card_mod: { style: 'x' }, style: 'old' };
        expect((await create(config)).findField('editor.cardMod')).toBeUndefined();
        expect(getSummary(config)).toEqual(['Nothing set']);

        customElements.define('card-mod', class extends HTMLElement { });
        const tester = await create(config);
        expect(tester.getField('editor.cardMod.old').value).toBe('old');
        expect(await tester.setField('editor.cardMod', {})).toEqual({ type, style: 'old' });
        expect(getSummary({ ...config, isVisible: false, apiId: 'x' })).toEqual(['Hidden on the dashboard', 'API ID: x', 'Card-mod styles']);
    });

    it('should change the old option of card-mod', async () => {
        const tester = await create({ style: 'old' });
        expect(await tester.setField('editor.cardMod.old', 'new')).toEqual({ type, style: 'new' });
    });
});
