import { EditorConfig } from '../src/editor/editor-config';
import { EditorProblems } from '../src/editor/editor-problems';
import { HomeAssistant } from '../src/ha/types';
import { editorHass } from './mockup-editor';

const type = 'custom:test';
const find = (config: Record<string, unknown>) => EditorProblems.find(editorHass, new EditorConfig({ type, ...config })).map(p => `${p.code} - ${p.text}`);

describe('EditorProblems', () => {
    it('should accept valid options and options of Home Assistant', () => {
        expect(find({ title: 'T', slider: null, showSwitch: false, entities: ['light.a', { entity: 'light.b', title: 'B' }], visibility: [], grid_options: {}, disabled: true })).toEqual([]);
    });

    it('should find unknown and removed options', () => {
        expect(find({ foo: 1, resources: 'x' })).toEqual([
            'foo - the card doesn\'t know this option.',
            'resources - this option was removed from the card and does nothing.'
        ]);
    });

    it('should find values that the card does not accept', () => {
        expect(find({ slider: 'round', sceneRows: 7 })).toEqual([
            'slider: round - the editor can\'t use this value and shows the default.',
            'sceneRows: 7 - the editor can\'t use this value and shows the default.'
        ]);
        expect(find({ hueStyle: { x: 'a'.repeat(100) } })[0].length).toBeLessThan(120);
    });

    it('should find values taken as on or off', () => {
        expect(find({ showSwitch: 0, expandGroups: 'yes' })).toEqual([
            'showSwitch: 0 - not true or false, the card takes it as off.',
            'expandGroups: yes - not true or false, the card takes it as on.'
        ]);
    });

    it('should find what is not available', () => {
        expect(find({ slider: 'mushroom', sceneProvider: ['ha-scenes', 'scene-presets'] })).toHaveLength(2);
        const services = { scene_presets: {} };
        expect(EditorProblems.find({ ...editorHass, services } as unknown as HomeAssistant, new EditorConfig({ type, sceneProvider: 'scene-presets' }))).toEqual([]);
    });

    it('should find wrong items of the lists', () => {
        expect(find({ entities: [null, 'light.a'], scenes: [{ entity: 'scene.a', colour: 'red' }, 'light.a'] })).toEqual([
            'entities[0]: null - not a valid item, the card can\'t use it.',
            'scenes[0].colour - the card doesn\'t know this option.',
            'scenes[1]: light.a - not a valid item, the card can\'t use it.'
        ]);
    });

    it('should find deprecated actions without their data', () => {
        expect(find({ onClickAction: 'scene' })).toEqual(['onClickAction: scene - the editor can\'t use this value and shows the default.']);
        expect(find({ onClickAction: 'scene', onClickData: 'scene.a', offClickAction: 'default' })).toEqual([]);
    });
});
