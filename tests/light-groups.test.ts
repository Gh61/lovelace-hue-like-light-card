import { LightGroups } from '../src/core/light-groups';
import { HomeAssistant } from '../src/ha/types';

type TestEntity = { attributes?: Record<string, unknown>, device?: string, platform?: string };

const createHass = (entities: Record<string, TestEntity>) => ({
    states: Object.fromEntries(Object.entries(entities).map(([id, e]) => [id, { entity_id: id, state: 'on', attributes: e.attributes ?? {} }])),
    entities: Object.fromEntries(Object.entries(entities).map(([id, e]) => [id, { entity_id: id, device_id: e.device, platform: e.platform }]))
}) as unknown as HomeAssistant;

describe('LightGroups', () => {
    it('should prefer group_entities over entity_id', () => {
        const hass = createHass({
            'light.new': { attributes: { group_entities: ['light.a'], entity_id: ['light.b'] } },
            'light.old': { attributes: { group_entities: [], entity_id: ['light.b'] } },
            'light.single': {}
        });

        expect(LightGroups.getMemberIds('light.new', hass)).toEqual(['light.a']);
        expect(LightGroups.getMemberIds('light.old', hass)).toEqual(['light.b']);
        expect(LightGroups.getMemberIds('light.single', hass)).toBeNull();
        expect(LightGroups.getMemberIds('light.missing', hass)).toBeNull();
    });

    it('should not take segments of a single light as a group', () => {
        const hass = createHass({
            'light.wled': { attributes: { group_entities: ['light.segment_1', 'light.segment_2'] }, device: 'wled' },
            'light.segment_1': { device: 'wled' },
            'light.segment_2': { device: 'wled' },
            'light.lamp': { device: 'lamp' },
            'light.group': { attributes: { group_entities: ['light.wled', 'light.lamp'] }, device: 'group' }
        });

        expect(LightGroups.isGroup('light.wled', hass)).toBe(false);
        expect(LightGroups.expand('light.wled', hass)).toEqual(['light.wled']);
        expect(LightGroups.expand('light.group', hass)).toEqual(['light.wled', 'light.lamp']);
    });

    it('should not take a light with disabled segments as a group', () => {
        const attributes = { group_entities: ['light.segment_1', 'light.segment_2'] };
        const oneDisabled = createHass({ 'light.wled': { attributes, device: 'wled' }, 'light.segment_1': { device: 'wled' } });
        const allDisabled = createHass({ 'light.wled': { attributes, device: 'wled' } });

        expect(LightGroups.isGroup('light.wled', oneDisabled)).toBe(false);
        expect(LightGroups.isGroup('light.wled', allDisabled)).toBe(false);
    });

    it('should take group_entities as a group when only some members share its device', () => {
        const hass = createHass({
            'light.group': { attributes: { group_entities: ['light.a', 'light.b'] }, device: 'device' },
            'light.a': { device: 'device' },
            'light.b': { device: 'other' }
        });

        expect(LightGroups.expand('light.group', hass)).toEqual(['light.a', 'light.b']);
    });

    it('should take members without a device as a group', () => {
        const hass = createHass({ 'light.group': { attributes: { group_entities: ['light.a', 'light.b'] } }, 'light.a': {}, 'light.b': {} });

        expect(LightGroups.expand('light.group', hass)).toEqual(['light.a', 'light.b']);
    });

    it('should expand entity_id members even when they share the device', () => {
        const hass = createHass({
            'light.group': { attributes: { entity_id: ['light.a', 'light.b'] }, device: 'device' },
            'light.a': { device: 'device' },
            'light.b': { device: 'device' }
        });

        expect(LightGroups.expand('light.group', hass)).toEqual(['light.a', 'light.b']);
    });

    it('should expand nested and circular groups, each light once', () => {
        const hass = createHass({
            'light.house': { attributes: { entity_id: ['light.room', 'light.a', 'light.b'] } },
            'light.room': { attributes: { group_entities: ['light.a', 'light.c', 'light.house'] } }
        });

        expect(LightGroups.expand('light.house', hass)).toEqual(['light.a', 'light.c', 'light.b']);
    });

    it('should recognize groups without known members', () => {
        const hass = createHass({
            'light.hue': { attributes: { is_hue_group: true } },
            'light.deconz': { attributes: { is_deconz_group: true } },
            'light.deconz_light': { attributes: { is_deconz_group: false } },
            'light.helper': { platform: 'group' },
            'light.single': { platform: 'hue' }
        });

        expect(['light.hue', 'light.deconz', 'light.deconz_light', 'light.helper', 'light.single'].filter(id => LightGroups.isGroup(id, hass)))
            .toEqual(['light.hue', 'light.deconz', 'light.helper']);
    });
});
