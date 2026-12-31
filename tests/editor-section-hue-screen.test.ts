import { ActionHandler } from '../src/core/action-handler';
import { EditorConfig } from '../src/editor/editor-config';
import { EditorSceneList } from '../src/editor/editor-scene-list';
import { EditorHueScreenSection } from '../src/editor/section-hue-screen';
import { HomeAssistant } from '../src/ha/types';
import { editorHass, SectionTester } from './mockup-editor';

const type = 'custom:test';
const [a, b] = ['scene.a', 'scene.b'];
const hassPresets = { ...editorHass, services: { scene_presets: {} } } as unknown as HomeAssistant;
const create = (config: Record<string, unknown>, h = editorHass) => SectionTester.create<EditorHueScreenSection>(EditorHueScreenSection.ElementName, { type, ...config }, h);
const getSummary = (config: Record<string, unknown>, h = editorHass) => EditorHueScreenSection.getSummary(h, new EditorConfig({ type, ...config }));

type Tester = SectionTester<EditorHueScreenSection>;
const click = async (tester: Tester, selector: string) => {
    tester.findAll(selector)[0].click();
    await tester.update();
};

describe('Editor - Hue Screen', () => {
    describe('scenes', () => {
        it('should write the own list after the first scene is added', async () => {
            const tester = await create({});
            expect(tester.getField('editor.scenes').value).toBe('auto');
            await tester.setField('editor.scenes', 'own');
            expect(tester.changes).toHaveLength(0);
            expect(tester.findField('editor.sceneOrder')).toBeUndefined();

            expect(await tester.setField('editor.scenes.add', a)).toEqual({ type, scenes: [a] });
            await click(tester, 'ha-icon-button[title=Remove]');
            expect(tester.changes[1]).toEqual({ type });
            expect(tester.getField('editor.scenes').value).toBe('own');
        });

        it('should return to the own list', async () => {
            const tester = await create({ scenes: [a, b] });
            expect(await tester.setField('editor.scenes', 'none')).toEqual({ type, scenes: [] });
            expect(await tester.setField('editor.scenes', 'auto')).toEqual({ type });
            expect(await tester.setField('editor.scenes', 'own')).toEqual({ type, scenes: [a, b] });
        });

        it('should write the settings of a scene', async () => {
            const tester = await create({ scenes: [a, { entity: b, x: 1 }] });
            await click(tester, 'ha-icon-button[title=Edit]');
            expect(await tester.setField('editor.title', 'T')).toEqual({ type, scenes: [{ entity: a, title: 'T' }, { entity: b, x: 1 }] });
            await tester.setField('editor.icon', 'mdi:sofa');
            await tester.setField('editor.title', '');
            await tester.setField('editor.icon', undefined);
            expect(await tester.setField('editor.scenes.color', 'warm')).toEqual({ type, scenes: [{ entity: a, color: 'warm' }, { entity: b, x: 1 }] });
            expect(await tester.setField('editor.scenes.color', undefined)).toEqual({ type, scenes: [a, { entity: b, x: 1 }] });
            expect(await tester.toggle('editor.scenes.noIcon')).toEqual({ type, scenes: [{ entity: a, icon: '' }, { entity: b, x: 1 }] });
            expect(await tester.toggle('editor.scenes.noIcon')).toEqual({ type, scenes: [a, { entity: b, x: 1 }] });
        });

        it('should refuse an activation that is not an action', async () => {
            const tester = await create({ scenes: [a] });
            await click(tester, 'ha-icon-button[title=Edit]');
            await tester.setField('editor.scenes.activation.action', 'script');
            expect(tester.changes).toHaveLength(0);
            expect(tester.getField('editor.scenes.activation.action').value).toBe('script');
            expect(await tester.setField('editor.scenes.activation.action', 'script.x')).toEqual({ type, scenes: [{ entity: a, activation: 'script.x' }] });
            expect(await tester.setField('editor.scenes.activationData', { y: 1 })).toEqual({ type, scenes: [{ entity: a, activation: 'script.x', activationData: { y: 1 } }] });
            expect(await tester.setField('editor.scenes.activation.action', 'script')).toEqual({ type, scenes: [{ entity: a, activationData: { y: 1 } }] });
            await tester.setField('editor.scenes.activation.action', 'script.x');
            expect(await tester.setField('editor.scenes.activationData', {})).toEqual({ type, scenes: [{ entity: a, activation: 'script.x' }] });
        });

        it('should show the list only of the own scenes', async () => {
            const tester = await create({ scenes: [] });
            expect(tester.getField('editor.scenes').value).toBe('none');
            expect(tester.findAll(EditorSceneList.ElementName)).toHaveLength(0);
        });
    });

    describe('sources', () => {
        it('should be offered only with Scene Presets', async () => {
            expect((await create({})).findField('editor.sceneProvider')).toBeUndefined();

            const tester = await create({ scenes: [a] }, hassPresets);
            expect(await tester.setField('editor.sceneProvider', 'presetsFirst')).toEqual({ type, scenes: [a], sceneProvider: ['scene-presets', 'ha-scenes'] });
            await tester.setField('editor.sceneProvider', 'presets');
            expect(tester.findField('editor.scenes')).toBeUndefined();
            expect(await tester.setField('editor.sceneProvider', 'ha')).toEqual({ type, scenes: [a] });
        });

        it('should be removable when Scene Presets are missing', async () => {
            const tester = await create({ sceneProvider: 'scene-presets' });
            expect(tester.findField('editor.sceneProvider')).toBeUndefined();
            await click(tester, 'ha-alert ha-button');
            expect(tester.changes).toEqual([{ type }]);
            expect(tester.findAll('ha-alert')).toHaveLength(0);
        });
    });

    it('should write the look and layout', async () => {
        const tester = await create({ hueStyle: false });
        await click(tester, '.expander');
        expect(tester.getField('editor.hueScreenStyle').value).toBe('same');
        expect(await tester.setField('editor.hueScreenStyle', 'hue')).toEqual({ type, hueStyle: false, hueScreenStyle: true });
        expect(await tester.setField('editor.hueScreenStyle', 'same')).toEqual({ type, hueStyle: false });
        expect(await tester.setField('editor.sceneRows', '3')).toEqual({ type, hueStyle: false, sceneRows: 3 });
        expect(await tester.setField('editor.sceneRows', '2')).toEqual({ type, hueStyle: false });
    });

    it('should report that the Hue Screen can not be opened', async () => {
        jest.spyOn(console, 'error').mockImplementationOnce(() => undefined);
        const tester = await create({ entity: 'light.test', slider: 'round' });
        await click(tester, 'ha-button');
        expect(tester.findAll('ha-alert')).toHaveLength(1);
    });

    it('should describe the settings', () => {
        expect(getSummary({})).toEqual(['Scenes from the areas', 'Same look as the card']);
        expect(getSummary({ scenes: [], hueScreenStyle: false, sceneRows: 3, lightRows: 1 })).toEqual(['No scenes', 'Look from the theme', 'Scene rows: 3']);
        expect(getSummary({ scenes: [a, null, { entity: b }] })).toEqual(['Scenes: a, b', 'Same look as the card']);
        expect(getSummary({ sceneOrder: 'name-desc' })[0]).toBe('Scenes from the areas, Z-A');
        expect(getSummary({ sceneProvider: 'scene-presets' }, hassPresets)).toEqual(['Scene Presets', 'Same look as the card']);
    });

    it('should open the Hue Screen with the edited config', async () => {
        const open = jest.spyOn(ActionHandler.prototype, 'openHueScreen').mockImplementation(() => undefined);
        const tester = await create({ entity: 'light.test', title: 'Edited' });
        await click(tester, 'ha-button');
        expect(open).toHaveBeenCalledTimes(1);
        expect(open.mock.contexts[0]).toMatchObject({ _config: { title: 'Edited' } });
        expect(tester.findAll('ha-alert')).toHaveLength(0);
        expect(tester.changes).toHaveLength(0);
    });

    it('should keep the config when the shown default is cleared', async () => {
        const tester = await create({});
        await tester.setField('editor.sceneOrder', undefined);
        expect(tester.changes).toHaveLength(0);
        expect(await tester.setField('editor.sceneOrder', 'name-asc')).toEqual({ type, sceneOrder: 'name-asc' });
        expect(await tester.setField('editor.sceneOrder', undefined)).toEqual({ type });
    });

    it('should forget the chosen own list when the scenes are changed elsewhere', async () => {
        const tester = await create({});
        await tester.setField('editor.scenes', 'own');
        tester.section.config = new EditorConfig({ type, title: 'T' });
        await tester.update();
        expect(tester.getField('editor.scenes').value).toBe('own');
        tester.section.config = new EditorConfig({ type, scenes: [] });
        await tester.update();
        tester.section.config = new EditorConfig({ type });
        await tester.update();
        expect(tester.getField('editor.scenes').value).toBe('auto');
    });

    it('should keep the activation open while it is edited', async () => {
        const tester = await create({ scenes: [{ entity: a, activation: 'script.x' }] });
        await click(tester, 'ha-icon-button[title=Edit]');
        const details = tester.findAll<HTMLDetailsElement>('details')[0];
        expect(details.open).toBe(true);
        details.dispatchEvent(new Event('toggle'));
        await tester.setField('editor.scenes.activation.action', '');
        expect(details.open).toBe(true);
    });
});
