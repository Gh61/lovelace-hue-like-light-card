import { EditorConfig } from '../src/editor/editor-config';
import { EditorExpander } from '../src/editor/editor-expander';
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
            expect(tester.getField('editor.option.scenes').value).toBe('auto');
            await tester.setField('editor.option.scenes', 'own');
            expect(tester.changes).toHaveLength(0);
            expect(tester.findField('editor.option.sceneOrder')).toBeUndefined();

            expect(await tester.setField('editor.option.scenes.add', a)).toEqual({ type, scenes: [a] });
            await click(tester, 'ha-icon-button[title^=Remove]');
            expect(tester.changes[1]).toEqual({ type });
            expect(tester.getField('editor.option.scenes').value).toBe('own');
        });

        it('should allow to add the same scene again', async () => {
            const tester = await create({ scenes: [{ entity: a, title: 'T' }] });
            expect(tester.getField('editor.option.scenes.add')).toMatchObject({ selector: { entity: { exclude_entities: [] } } });
            expect(await tester.setField('editor.option.scenes.add', a)).toEqual({ type, scenes: [{ entity: a, title: 'T' }, a] });

            await click(tester, 'ha-icon-button[title^=Edit]:not([title$=T])');
            expect(await tester.setField('editor.option.title', 'U')).toEqual({ type, scenes: [{ entity: a, title: 'T' }, { entity: a, title: 'U' }] });
        });

        it('should return to the own list', async () => {
            const tester = await create({ scenes: [a, b] });
            expect(await tester.setField('editor.option.scenes', 'none')).toEqual({ type, scenes: [] });
            expect(await tester.setField('editor.option.scenes', 'auto')).toEqual({ type });
            expect(await tester.setField('editor.option.scenes', 'own')).toEqual({ type, scenes: [a, b] });
        });

        it('should write the settings of a scene', async () => {
            const tester = await create({ scenes: [a, { entity: b, x: 1 }] });
            await click(tester, 'ha-icon-button[title^=Edit]');
            expect(await tester.setField('editor.option.title', 'T')).toEqual({ type, scenes: [{ entity: a, title: 'T' }, { entity: b, x: 1 }] });
            await tester.setField('editor.option.icon', 'mdi:sofa');
            await tester.setField('editor.option.title', '');
            await tester.setField('editor.option.icon', undefined);
            expect(await tester.setField('editor.sceneItem.color', 'warm')).toEqual({ type, scenes: [{ entity: a, color: 'warm' }, { entity: b, x: 1 }] });
            expect(await tester.setField('editor.sceneItem.color', undefined)).toEqual({ type, scenes: [a, { entity: b, x: 1 }] });
            expect(await tester.toggle('editor.sceneItem.icon.show')).toEqual({ type, scenes: [{ entity: a, icon: '' }, { entity: b, x: 1 }] });
            expect(tester.getField('editor.option.icon').disabled).toBe(true);
            expect(await tester.toggle('editor.sceneItem.icon.show')).toEqual({ type, scenes: [a, { entity: b, x: 1 }] });
        });

        it('should refuse an activation that is not an action', async () => {
            const tester = await create({ scenes: [a] });
            await click(tester, 'ha-icon-button[title^=Edit]');
            await tester.setField('editor.sceneItem.activation.action', 'script');
            expect(tester.changes).toHaveLength(0);
            expect(tester.getField('editor.sceneItem.activation.action').value).toBe('script');
            expect(await tester.setField('editor.sceneItem.activation.action', 'script.x')).toEqual({ type, scenes: [{ entity: a, activation: 'script.x' }] });
            expect(await tester.setField('editor.sceneItem.activationData', { y: 1 })).toEqual({ type, scenes: [{ entity: a, activation: 'script.x', activationData: { y: 1 } }] });
            expect(await tester.setField('editor.sceneItem.activation.action', 'script')).toEqual({ type, scenes: [{ entity: a, activationData: { y: 1 } }] });
            await tester.setField('editor.sceneItem.activation.action', 'script.x');
            expect(await tester.setField('editor.sceneItem.activationData', {})).toEqual({ type, scenes: [{ entity: a, activation: 'script.x' }] });
        });

        it('should show the list only of the own scenes', async () => {
            const tester = await create({ scenes: [] });
            expect(tester.getField('editor.option.scenes').value).toBe('none');
            expect(tester.findAll(EditorSceneList.ElementName)).toHaveLength(0);
        });
    });

    describe('sources', () => {
        it('should be offered only with Scene Presets', async () => {
            expect((await create({})).findField('editor.option.sceneProvider')).toBeUndefined();

            const tester = await create({ scenes: [a] }, hassPresets);
            expect(await tester.setField('editor.option.sceneProvider', 'presetsFirst')).toEqual({ type, scenes: [a], sceneProvider: ['scene-presets', 'ha-scenes'] });
            await tester.setField('editor.option.sceneProvider', 'presets');
            expect(tester.findField('editor.option.scenes')).toBeUndefined();
            expect(await tester.setField('editor.option.sceneProvider', 'ha')).toEqual({ type, scenes: [a] });
        });

        it('should be removable when Scene Presets are missing', async () => {
            const tester = await create({ sceneProvider: 'scene-presets' });
            expect(tester.findField('editor.option.sceneProvider')).toBeUndefined();
            await click(tester, 'ha-alert ha-button');
            expect(tester.changes).toEqual([{ type }]);
            expect(tester.findAll('ha-alert')).toHaveLength(0);
        });
    });

    it('should write the look and layout', async () => {
        const tester = await create({ hueStyle: false });
        const expander = tester.findAll('button[aria-expanded]')[0];
        expect(expander.getAttribute('aria-expanded')).toBe('false');
        await click(tester, 'button[aria-expanded]');
        expect(expander.getAttribute('aria-expanded')).toBe('true');
        expect(expander.querySelector('slot')).toBeNull();
        expect(tester.getField('editor.option.hueScreenStyle').value).toBe('same');
        expect(await tester.setField('editor.option.hueScreenStyle', 'hue')).toEqual({ type, hueStyle: false, hueScreenStyle: true });
        expect(await tester.setField('editor.option.hueScreenStyle', 'same')).toEqual({ type, hueStyle: false });
        expect(await tester.setField('editor.option.sceneRows', '3')).toEqual({ type, hueStyle: false, sceneRows: 3 });
        expect(await tester.setField('editor.option.sceneRows', '2')).toEqual({ type, hueStyle: false });
    });

    it('should describe the settings', () => {
        expect(getSummary({})).toEqual(['Scenes from the areas', 'Same look as the card']);
        expect(getSummary({ scenes: [], hueScreenStyle: false, sceneRows: 3, lightRows: 1 })).toEqual(['No scenes', 'Look from the theme', 'Scene rows: 3']);
        expect(getSummary({ scenes: [a, null, { entity: b }] })).toEqual(['Scenes: a, b', 'Same look as the card']);
        expect(getSummary({ sceneOrder: 'name-desc' })[0]).toBe('Scenes from the areas, Z-A');
        expect(getSummary({ sceneProvider: 'scene-presets' }, hassPresets)).toEqual(['Scene Presets', 'Same look as the card']);
    });

    it('should keep the config when the shown default is cleared', async () => {
        const tester = await create({});
        await tester.setField('editor.option.sceneOrder', undefined);
        expect(tester.changes).toHaveLength(0);
        expect(await tester.setField('editor.option.sceneOrder', 'name-asc')).toEqual({ type, sceneOrder: 'name-asc' });
        expect(await tester.setField('editor.option.sceneOrder', undefined)).toEqual({ type });
    });

    it('should forget the chosen own list when the scenes are changed elsewhere', async () => {
        const tester = await create({});
        await tester.setField('editor.option.scenes', 'own');
        tester.section.config = new EditorConfig({ type, title: 'T' });
        await tester.update();
        expect(tester.getField('editor.option.scenes').value).toBe('own');
        tester.section.config = new EditorConfig({ type, scenes: [] });
        await tester.update();
        tester.section.config = new EditorConfig({ type });
        await tester.update();
        expect(tester.getField('editor.option.scenes').value).toBe('auto');
    });

    it('should open the activation only when something is set', async () => {
        const tester = await create({ scenes: [a, { entity: b, activationData: { x: 1 } }] });
        const isOpen = () => tester.findAll(EditorSceneList.ElementName)[0].shadowRoot!.querySelector(EditorExpander.ElementName)!.shadowRoot!.querySelector('.open') != null;
        await click(tester, 'ha-icon-button[title^=Edit]');
        expect(isOpen()).toBe(false);
        await click(tester, 'ha-icon-button[title^=Edit]');
        expect(isOpen()).toBe(true);
    });

    it('should keep the activation open while it is edited', async () => {
        const tester = await create({ scenes: [{ entity: a, activation: 'script.x' }] });
        await click(tester, 'ha-icon-button[title^=Edit]');
        const expander = tester.findAll(EditorSceneList.ElementName)[0].shadowRoot!.querySelector(EditorExpander.ElementName)!;
        const isOpen = () => expander.shadowRoot!.querySelector('.open') != null;
        expect(isOpen()).toBe(true);
        await tester.setField('editor.sceneItem.activation.action', '');
        expect(isOpen()).toBe(true);
    });

    it('should offer the actions of Home Assistant when their picker is loaded', async () => {
        const tester = await create({ scenes: [a] });
        await click(tester, 'ha-icon-button[title^=Edit]');
        expect(tester.findAll('ha-service-picker')).toHaveLength(0);

        customElements.define('ha-service-picker', class extends HTMLElement { });
        await tester.update();
        expect(tester.findField('editor.sceneItem.activation.action')).toBeUndefined();

        expect(tester.findAll('ha-service-picker')[0]).toHaveProperty('hass', tester.section.hass); // older versions of HA need it
        const choose = async (value?: string) => {
            tester.findAll('ha-service-picker')[0].dispatchEvent(new CustomEvent('value-changed', { detail: { value } }));
            await tester.update();
            return tester.changes[tester.changes.length - 1];
        };
        expect(await choose('hue.activate_scene')).toEqual({ type, scenes: [{ entity: a, activation: 'hue.activate_scene' }] });
        expect(await choose(undefined)).toEqual({ type, scenes: [a] });
    });
});
