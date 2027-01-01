import { HueApiProvider } from '../src/core/api-provider';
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
        expect(await tester.toggle('editor.option.isVisible')).toEqual({ type, isVisible: false });
        expect(tester.findAll('ha-alert')).toHaveLength(1);
        await tester.setField('editor.option.apiId', 'room');
        expect(tester.findAll('ha-alert')).toHaveLength(0);
    });

    it('should show how to open the Hue Screen by the ID', async () => {
        const tester = await create({ apiId: 'room1' });
        const hash = `#${Consts.ApiProviderName}:room1_openHueScreen`;
        expect(tester.findAll<EditorCopy>(EditorCopy.ElementName).map(e => e.code)).toEqual([hash, 'http://localhost/' + hash]);
        expect(tester.findAll('.warning')).toHaveLength(0);

        await tester.setField('editor.option.apiId', 'můj pokoj');
        expect(tester.findAll('.warning')).toHaveLength(1);
        expect(await tester.setField('editor.option.apiId', '')).toEqual({ type });
        expect(tester.findAll(EditorCopy.ElementName)).toHaveLength(0);
    });

    it('should warn about an ID used by another card', async () => {
        const cardCount = jest.spyOn(HueApiProvider, 'getCardCount').mockImplementation(id => id === 'free' ? 0 : 1);
        const tester = await create({ apiId: 'room' });
        expect(tester.findAll('ha-alert')).toHaveLength(0); // only the edited card itself
        await tester.setField('editor.option.apiId', 'other');
        expect(tester.findAll('ha-alert')).toHaveLength(1);
        await tester.setField('editor.option.apiId', 'free');
        expect(tester.findAll('ha-alert')).toHaveLength(0);

        cardCount.mockReturnValue(2);
        await tester.setField('editor.option.apiId', 'room');
        expect(tester.findAll('ha-alert')).toHaveLength(1);
        cardCount.mockRestore();
    });

    it('should describe what is set', () => {
        expect(getSummary({})).toEqual(['Nothing set']);
        expect(getSummary({ isVisible: false, apiId: 'x' })).toEqual(['Hidden on the dashboard', 'API ID: x']);
    });
});
