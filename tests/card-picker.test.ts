import { HomeAssistant } from '../src/ha/types';
import { CardPicker } from '../src/core/card-picker';
import { HueLikeLightCard } from '../src/hue-like-light-card';
import { Consts } from '../src/types/consts';
import { IHassWindow } from '../src/types/types-hass';
import './mockup-ha-elements';

const type = 'custom:' + Consts.CardElementName;

interface TestEntity {
    state?: string;
    area?: string;
    deviceArea?: string;
    hidden?: boolean;
    category?: string;
    members?: string[];
}

function createHass(entities: Record<string, TestEntity>): HomeAssistant {
    const hass = { states: {}, entities: {}, devices: {} } as Record<string, Record<string, unknown>>;
    Object.entries(entities).forEach(([id, e]) => {
        hass.states[id] = { entity_id: id, state: e.state ?? 'off', attributes: { entity_id: e.members } };
        hass.entities[id] = { entity_id: id, area_id: e.area, device_id: `device_${id}`, hidden: e.hidden, entity_category: e.category };
        hass.devices[`device_${id}`] = { id: `device_${id}`, area_id: e.deviceArea };
    });
    return hass as unknown as HomeAssistant;
}

function getStubConfig(entities: Record<string, TestEntity>) {
    return CardPicker.getStubConfig(createHass(entities), Object.keys(entities));
}

describe('CardPicker', () => {
    describe('getStubConfig', () => {
        it('should prefer the area with the most lights on', () => {
            expect(getStubConfig({
                'light.a': { area: 'kitchen' },
                'light.b': { area: 'kitchen' },
                'light.c': { area: 'kitchen', state: 'on' },
                'light.d': { area: 'bedroom', state: 'on' },
                'light.e': { deviceArea: 'bedroom', state: 'on' }
            })).toEqual({ type, area: 'bedroom', expandGroups: true });
        });

        it('should prefer the first of equal areas', () => {
            expect(getStubConfig({
                'light.a': { area: 'kitchen', state: 'on' },
                'light.b': { area: 'bedroom', state: 'on' }
            })).toEqual({ type, area: 'kitchen', expandGroups: true });
        });

        it('should prefer a light that is on to an area with all lights off', () => {
            expect(getStubConfig({
                'light.a': { area: 'kitchen' },
                'light.b': { state: 'on' }
            })).toEqual({ type, entity: 'light.b', expandGroups: true });
        });

        it('should use an area when all lights are off', () => {
            expect(getStubConfig({
                'light.a': {},
                'light.b': { area: 'kitchen' }
            })).toEqual({ type, area: 'kitchen', expandGroups: true });
        });

        it('should use the first light when no light is in an area', () => {
            expect(getStubConfig({
                'sensor.a': { state: 'on', area: 'kitchen' },
                'light.b': {},
                'light.c': {}
            })).toEqual({ type, entity: 'light.b', expandGroups: true });
        });

        it('should skip hidden lights and lights from the settings of a device', () => {
            expect(getStubConfig({
                'light.hidden': { state: 'on', area: 'kitchen', hidden: true },
                'light.status_led': { state: 'on', area: 'kitchen', category: 'config' },
                'light.regular': {}
            })).toEqual({ type, entity: 'light.regular', expandGroups: true });
        });

        it('should use a light without a registry entry', () => {
            const hass = { states: { 'light.yaml': { state: 'on' } }, entities: {}, devices: {} } as unknown as HomeAssistant;
            expect(CardPicker.getStubConfig(hass, ['light.yaml'])).toEqual({ type, entity: 'light.yaml', expandGroups: true });
        });

        it('should return only the type when there is no light', () => {
            expect(getStubConfig({ 'switch.a': { state: 'on' } })).toEqual({ type });
        });

        it('should be used by the card for unused and used entities', () => {
            const hass = createHass({ 'light.used': { state: 'on' }, 'light.unused': {} });
            expect(HueLikeLightCard.getStubConfig(hass, ['light.unused'], ['light.used'])).toEqual({ type, entity: 'light.used', expandGroups: true });
        });

        it('should prefer an unused light to a used one in the same state', () => {
            const hass = createHass({ 'light.used': {}, 'light.unused': {} });
            expect(HueLikeLightCard.getStubConfig(hass, ['light.unused'], ['light.used'])).toEqual({ type, entity: 'light.unused', expandGroups: true });
        });
    });

    describe('getStubConfig with groups', () => {
        it('should use a group with all lights of the area as the group entity', () => {
            expect(getStubConfig({
                'light.room': { area: 'kitchen', members: ['light.a', 'light.b'] },
                'light.a': { area: 'kitchen' },
                'light.b': { area: 'kitchen' }
            })).toEqual({ type, area: 'kitchen', expandGroups: true, groupEntity: 'light.room' });
        });

        it('should not use a group with some lights of the area as the group entity', () => {
            expect(getStubConfig({
                'light.group': { area: 'kitchen', members: ['light.a'] },
                'light.a': { area: 'kitchen' },
                'light.b': { area: 'kitchen' }
            })).toEqual({ type, area: 'kitchen', expandGroups: true });
        });

        it('should not use a group with lights from another area next to other lights as the group entity', () => {
            expect(getStubConfig({
                'light.zone': { area: 'kitchen', members: ['light.a', 'light.b'] },
                'light.a': { area: 'kitchen' },
                'light.c': { area: 'kitchen' },
                'light.b': { area: 'bedroom' }
            })).toEqual({ type, area: 'kitchen', expandGroups: true });
        });

        it('should not use a group without the lights that another group brings from another area as the group entity', () => {
            expect(getStubConfig({
                'light.room': { area: 'kitchen', members: ['light.a', 'light.b'] },
                'light.zone': { area: 'kitchen', members: ['light.a', 'light.c'] },
                'light.a': { area: 'kitchen' },
                'light.b': { area: 'kitchen' },
                'light.c': { area: 'bedroom' }
            })).toEqual({ type, area: 'kitchen', expandGroups: true });
        });

        it('should use a group with a nested group as the group entity', () => {
            expect(getStubConfig({
                'light.nested': { area: 'kitchen', members: ['light.a'] },
                'light.room': { area: 'kitchen', members: ['light.nested', 'light.b'] },
                'light.a': { area: 'kitchen' },
                'light.b': { area: 'kitchen' }
            })).toEqual({ type, area: 'kitchen', expandGroups: true, groupEntity: 'light.room' });
        });

        it('should not use a group without any available light as the group entity', () => {
            expect(getStubConfig({ 'light.room': { area: 'kitchen', members: ['light.removed'] } })).toEqual({ type, area: 'kitchen', expandGroups: true });
        });

        it('should expand a group whose lights have no area', () => {
            expect(getStubConfig({
                'light.group': { area: 'kitchen', members: ['light.a', 'light.b'] },
                'light.a': {},
                'light.b': {}
            })).toEqual({ type, area: 'kitchen', expandGroups: true, groupEntity: 'light.group' });
        });

        it('should ignore disabled members of a group', () => {
            expect(getStubConfig({
                'light.room': { area: 'kitchen', members: ['light.a', 'light.disabled'] },
                'light.a': { area: 'kitchen' }
            })).toEqual({ type, area: 'kitchen', expandGroups: true, groupEntity: 'light.room' });
        });

        it('should not count a group next to its lights', () => {
            expect(getStubConfig({
                'light.room': { area: 'kitchen', members: ['light.a', 'light.b'] },
                'light.a': { area: 'kitchen' },
                'light.b': { area: 'kitchen' },
                'light.c': { area: 'bedroom' },
                'light.d': { area: 'bedroom' },
                'light.e': { area: 'bedroom' }
            })).toEqual({ type, area: 'bedroom', expandGroups: true });
        });

        it('should replace a group without an area by its lights', () => {
            expect(getStubConfig({ 'light.group': { members: ['light.a'] }, 'light.a': {} }))
                .toEqual({ type, entity: 'light.group', expandGroups: true, groupEntity: 'light.group' });
        });
    });

    describe('getEntitySuggestion', () => {
        it('should offer the card for a light', () => {
            expect(CardPicker.getEntitySuggestion(createHass({ 'light.a': {} }), 'light.a')).toEqual({ config: { type, entity: 'light.a', expandGroups: true } });
        });

        it.each(['switch.a', 'sensor.light', 'lightx.a'])('should not offer the card for %s', entityId => {
            expect(CardPicker.getEntitySuggestion(createHass({}), entityId)).toBeNull();
        });

        it('should replace a group by its lights', () => {
            const hass = createHass({ 'light.room': { members: ['light.a'] }, 'light.a': {} });
            expect(CardPicker.getEntitySuggestion(hass, 'light.room'))
                .toEqual({ config: { type, entity: 'light.room', expandGroups: true, groupEntity: 'light.room' } });
        });
    });

    it('should be registered in Home Assistant with the preview and the suggestion', () => {
        const info = (window as IHassWindow).customCards!.find(c => c.type === Consts.CardElementName)!;
        expect(info.preview).toBe(true);
        expect(info.getEntitySuggestion!(createHass({}), 'light.a')?.config.entity).toBe('light.a');
    });
});
