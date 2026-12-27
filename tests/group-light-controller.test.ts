import { AreaLightController } from '../src/core/area-light-controller';
import { Color } from '../src/core/colors/color';
import { GlobalLights } from '../src/core/global-lights';
import { GroupLightController } from '../src/core/group-light-controller';
import { HomeAssistant } from '../src/ha/types';
import { Consts } from '../src/types/consts';

type TestStates = Record<string, { state: string, members?: string[], groupEntities?: string[] }>;

const createStates = (states: TestStates) => Object.fromEntries(Object.entries(states).map(([id, s]) =>
    [id, { entity_id: id, state: s.state, attributes: { brightness: s.state === 'on' ? 255 : undefined, entity_id: s.members, group_entities: s.groupEntities } }]));

/** Creates controller of `light.group`. */
function createGroup(states: TestStates) {
    const callService = jest.fn((..._args: unknown[]) => Promise.resolve());
    const createHass = (newStates: TestStates) => ({ states: createStates(newStates), callService }) as unknown as HomeAssistant;

    const group = new GroupLightController('light.group');
    group.hass = createHass(states);
    return {
        group,
        setStates: (newStates: TestStates) => group.hass = createHass(newStates),
        getData: () => callService.mock.calls.map(c => c[2] as Record<string, unknown>),
        getTargets: () => callService.mock.calls.map(c => (c[2] as Record<string, unknown>).entity_id)
    };
}

const members = ['light.a', 'light.b', 'light.c'];
const partiallyLit: TestStates = {
    'light.group': { state: 'on', members },
    'light.a': { state: 'on' },
    'light.b': { state: 'off' },
    'light.c': { state: 'on' }
};
const allOff: TestStates = {
    'light.group': { state: 'off', members },
    'light.a': { state: 'off' },
    'light.b': { state: 'off' },
    'light.c': { state: 'off' }
};

describe('GroupLightController', () => {
    it('should change only the lit members of a partially lit group', () => {
        const { group, getData } = createGroup(partiallyLit);
        const lit = ['light.a', 'light.c'];

        group.setBrightnessValue(20);
        group.setColorTemp(3000);
        group.setColor(new Color(255, 0, 0));

        expect(getData()).toEqual([
            { entity_id: lit, brightness: 51 },
            { entity_id: lit, color_temp_kelvin: 3000 },
            { entity_id: lit, rgb_color: [255, 0, 0] }
        ]);
        expect(group.brightnessValue).toBe(20);
    });

    it('should send one command to the group when all members are on or all are off', () => {
        const on = createGroup({ 'light.group': { state: 'on', members: ['light.a', 'light.b'] }, 'light.a': { state: 'on' }, 'light.b': { state: 'on' } });
        const off = createGroup(allOff);

        [on, off].forEach(({ group, getTargets }) => {
            group.setBrightnessValue(20);
            expect(getTargets()).toEqual(['light.group']);
        });
    });

    it('should change the whole group when it is off with some members lit', () => {
        const states = { ...partiallyLit, 'light.group': { state: 'off', members } };
        const allMode = createGroup(states);
        allMode.group.setBrightnessValue(20);
        expect(allMode.getTargets()).toEqual(['light.group']);

        // members of a just turned off group are still reported as on
        const turnedOff = createGroup(partiallyLit);
        turnedOff.group.turnOff();
        turnedOff.group.setBrightnessValue(20);
        expect(turnedOff.getTargets()).toEqual(['light.group', 'light.group']);
    });

    it('should turn off only the lit members with zero brightness', () => {
        const { group, getTargets } = createGroup(partiallyLit);

        group.setBrightnessValue(0);

        expect(getTargets()).toEqual([['light.a', 'light.c']]);
    });

    it('should ignore unavailable and missing members', () => {
        const { group, getTargets } = createGroup({
            'light.group': { state: 'on', members: ['light.a', 'light.b', 'light.missing'] },
            'light.a': { state: 'on' },
            'light.b': { state: 'unavailable' }
        });

        group.setBrightnessValue(20);

        expect(getTargets()).toEqual(['light.group']);
    });

    it('should send the command to the group when its members are not known', () => {
        const { group, getTargets } = createGroup({ 'light.group': { state: 'on' } });

        group.setBrightnessValue(20);

        expect(getTargets()).toEqual(['light.group']);
    });

    it('should use members of nested groups, each of them once', () => {
        const { group, getTargets } = createGroup({
            'light.group': { state: 'on', members: ['light.nested', 'light.a', 'light.b'] },
            'light.nested': { state: 'on', members: ['light.a', 'light.c', 'light.group'] },
            'light.a': { state: 'on' },
            'light.b': { state: 'on' },
            'light.c': { state: 'off' }
        });

        group.setBrightnessValue(20);

        expect(getTargets()).toEqual([['light.a', 'light.b']]);
    });

    it('should use members from group_entities', () => {
        const { group, getTargets } = createGroup({
            'light.group': { state: 'on', groupEntities: members },
            'light.a': { state: 'on' },
            'light.b': { state: 'off' },
            'light.c': { state: 'on' }
        });

        group.setBrightnessValue(20);

        expect(getTargets()).toEqual([['light.a', 'light.c']]);
    });

    it('should turn the whole group on and off', () => {
        const { group, getTargets } = createGroup(partiallyLit);

        group.turnOff();
        group.turnOn();

        expect(getTargets()).toEqual(['light.group', 'light.group']);
    });

    it('should keep the target during the brightness preview', () => {
        const { group, setStates, getTargets } = createGroup(partiallyLit);
        const lit = ['light.a', 'light.c'];

        group.previewBrightnessValue(0);
        group.setBrightnessValue(0);
        setStates(allOff);
        group.previewBrightnessValue(20);
        group.setBrightnessValue(20);
        group.releaseBrightnessPreview();
        group.setBrightnessValue(30);

        expect(getTargets()).toEqual([lit, lit, 'light.group']);
    });
});

describe('GroupLightController just turned on', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const createTurnedOn = () => {
        const created = createGroup(allOff);
        created.group.turnOn();
        created.setStates(partiallyLit); // the members are reported one by one
        return created;
    };

    it('should change the whole group while its members are being reported', () => {
        const { group, getTargets } = createTurnedOn();

        group.setBrightnessValue(20);

        expect(getTargets()).toEqual(['light.group', 'light.group']);
    });

    it('should change only the lit members when a member is turned off after all were reported', () => {
        const { group, setStates, getTargets } = createTurnedOn();

        setStates({ ...partiallyLit, 'light.b': { state: 'on' } });
        setStates(partiallyLit);
        group.setBrightnessValue(20);

        expect(getTargets()[1]).toEqual(['light.a', 'light.c']);
    });

    it('should change only the lit members when a member is not reported in time', () => {
        const { group, getTargets } = createTurnedOn();

        jest.advanceTimersByTime(Consts.AssumedStateTimeout);
        group.setBrightnessValue(20);

        expect(getTargets()[1]).toEqual(['light.a', 'light.c']);
    });

    it('should change only the lit members after activating a scene', () => {
        const { group, setStates, getTargets } = createGroup(allOff);

        group.turnOn('scene.test');
        setStates(partiallyLit);
        group.setBrightnessValue(20);

        expect(getTargets()).toEqual(['scene.test', ['light.a', 'light.c']]);
    });
});

describe('GlobalLights', () => {
    it('should create the group controller only for lights that are or can be groups', () => {
        const hass = { states: createStates({
            'light.global_group': { state: 'on', members },
            'light.global_group_entities': { state: 'on', groupEntities: members },
            'light.global_single': { state: 'on' },
            'light.global_unavailable': { state: 'unavailable' }
        }) } as unknown as HomeAssistant;
        const isGroup = (id: string) => GlobalLights.getLightContainer(id, hass) instanceof GroupLightController;

        expect(isGroup('light.global_group')).toBe(true);
        expect(isGroup('light.global_group_entities')).toBe(true);
        expect(isGroup('light.global_single')).toBe(false);
        expect(isGroup('light.global_unavailable')).toBe(true);
        expect(isGroup('light.global_missing')).toBe(true);
    });

    it('should create the group controller for a group without known members', () => {
        const id = 'light.global_helper';
        const hass = { states: createStates({ [id]: { state: 'on' } }), entities: { [id]: { platform: 'group' } } } as unknown as HomeAssistant;

        expect(GlobalLights.getLightContainer(id, hass)).toBeInstanceOf(GroupLightController);
    });

    it('should create the plain controller for groups of the relative light group integrations', () => {
        ['relative_light_group', 'relative_brightness_light_group'].forEach(platform => {
            const id = `light.global_${platform}`;
            const hass = { states: createStates({ [id]: { state: 'on', members } }), entities: { [id]: { platform } } } as unknown as HomeAssistant;

            expect(GlobalLights.getLightContainer(id, hass)).not.toBeInstanceOf(GroupLightController);
        });
    });

    it('should let the area change only the lit members of its group', () => {
        const callService = jest.fn((..._args: unknown[]) => Promise.resolve());
        const hass = { states: createStates({ ...partiallyLit, 'light.area_group': { state: 'on', members } }), callService } as unknown as HomeAssistant;
        const area = new AreaLightController(hass, ['light.area_group'], new Color(1, 2, 3));
        area.hass = hass;

        area.setBrightnessValue(20);

        expect(callService.mock.calls).toEqual([['light', 'turn_on', { entity_id: ['light.a', 'light.c'], brightness: 51 }]]);
    });
});
