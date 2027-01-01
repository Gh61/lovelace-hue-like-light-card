import { HassWsClient } from '../src/core/hass-ws-client';
import { HomeAssistant } from '../src/ha/types';
import { HueLikeLightCardConfig } from '../src/types/config';
import { HueLikeLightCardConfigInterface, SceneOrder, SceneProvider } from '../src/types/types-config';
import { HassLabelInfo, HassSearchDeviceResult } from '../src/types/types-hass';
import { PresetTargets } from '../src/types/types-hue-preset';

interface WsMessage {
    type: string;
    item_type?: string;
    item_id?: string;
}

const relatedResults: Record<string, Record<string, HassSearchDeviceResult>> = {
    floor: {
        ground_floor: {
            config_entry: [],
            entity: ['light.floor_1', 'switch.floor', 'light.floor_2'],
            scene: ['scene.floor_b', 'scene.floor_a']
        },
        empty_floor: {
            config_entry: [],
            entity: ['sensor.empty']
        }
    },
    area: {
        living_room: {
            config_entry: [],
            entity: ['light.living_1', 'light.living_2', 'sensor.living'],
            scene: ['scene.living_relax', 'scene.living_bright']
        },
        empty_area: {
            config_entry: [],
            entity: ['sensor.empty']
        },
        broken: {
            config_entry: []
        },
        partly_disabled: {
            config_entry: [],
            entity: ['light.living_1', 'light.disabled_1', 'light.disabled_2']
        },
        disabled_scene: {
            config_entry: [],
            entity: ['light.living_1'],
            scene: ['scene.living_relax', 'scene.disabled']
        },
        all_disabled: {
            config_entry: [],
            entity: ['light.disabled_1']
        }
    },
    label: {
        party: {
            config_entry: [],
            entity: ['light.party_1', 'light.living_1'],
            scene: ['scene.party']
        },
        no_icon: {
            config_entry: [],
            entity: ['light.no_icon']
        },
        empty_label: {
            config_entry: [],
            entity: ['switch.empty']
        }
    }
};

const labelRegistry: HassLabelInfo[] = [
    { label_id: 'party', name: 'Party Lights', icon: 'mdi:party-popper' },
    { label_id: 'no_icon', name: 'No Icon' },
    { label_id: 'empty_label', name: 'Empty Label' },
    { label_id: 'broken', name: 'Broken' }
];

const createHass = () => {
    const sendMessagePromise = jest.fn(async (msg: WsMessage) => {
        if (msg.type === 'config/label_registry/list')
            return labelRegistry;

        if (msg.type === 'search/related') {
            if (msg.item_id === 'broken')
                throw new Error('WS failure');

            // copy - loaded scenes are sorted in place
            return JSON.parse(JSON.stringify(relatedResults[msg.item_type!]?.[msg.item_id!] ?? {}));
        }

        throw new Error(`Unexpected message ${msg.type}`);
    });

    // every light and scene of the fixtures has a state, except the disabled ones
    const states = Object.fromEntries(
        [
            'light.floor_1', 'light.floor_2', 'light.living_1', 'light.living_2', 'light.party_1', 'light.no_icon',
            'scene.floor_a', 'scene.floor_b', 'scene.living_relax', 'scene.living_bright', 'scene.party', 'scene.area of light.living'
        ].map(id => [id, { entity_id: id, state: 'on', attributes: {} }])
    );
    const hass = {
        connection: { sendMessagePromise },
        states,
        floors: { ground_floor: { name: 'Ground Floor' } },
        areas: { living_room: { name: 'Living Room' }, partly_disabled: { name: 'Partly Disabled' }, disabled_scene: { name: 'Disabled Scene' } }
    } as unknown as HomeAssistant;

    return { hass, sendMessagePromise };
};

const initConfig = async (plainConfig: HueLikeLightCardConfigInterface) => {
    const { hass, sendMessagePromise } = createHass();
    // no scene provider - avoids fire&forget loading of scenes from entity areas
    const config = new HueLikeLightCardConfig({ sceneProvider: [], ...plainConfig });
    await config.init(hass);
    return { config, sendMessagePromise };
};

describe('Config init', () => {
    it('should load floor lights, title and scenes', async () => {
        const { config } = await initConfig({ floor: 'Ground Floor' });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.floor_1', 'light.floor_2']);
        expect(config.title).toBe('Ground Floor');
        expect(config.scenes.map(s => s.entity)).toStrictEqual(['scene.floor_b', 'scene.floor_a']);
    });

    it('should skip area entities without a state and warn (#398)', async () => {
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        try {
            const { config } = await initConfig({ area: 'Partly Disabled' });

            expect(config.getEntities().getIdList()).toStrictEqual(['light.living_1']);
            expect(warnSpy).toHaveBeenCalledTimes(1);
            expect(warnSpy.mock.calls[0][0]).toContain('light.disabled_1, light.disabled_2');
        }
        finally {
            warnSpy.mockRestore();
        }
    });

    it('should skip area scenes without a state', async () => {
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        try {
            const { config } = await initConfig({ area: 'Disabled Scene' });

            expect(config.scenes.map(s => s.entity)).toStrictEqual(['scene.living_relax']);
            expect(warnSpy).toHaveBeenCalledTimes(1);
            expect(warnSpy.mock.calls[0][0]).toContain('scene.disabled');
        }
        finally {
            warnSpy.mockRestore();
        }
    });

    it('should keep area entities that are only not loaded yet', async () => {
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        try {
            const { hass } = createHass();
            hass.entities = { 'light.disabled_1': { entity_id: 'light.disabled_1' } } as unknown as HomeAssistant['entities'];
            const config = new HueLikeLightCardConfig({ sceneProvider: [], area: 'Partly Disabled' });
            await config.init(hass);

            expect(config.getEntities().getIdList()).toStrictEqual(['light.living_1', 'light.disabled_1']);
            expect(warnSpy.mock.calls[0][0]).toContain('light.disabled_2');
            expect(warnSpy.mock.calls[0][0]).not.toContain('light.disabled_1');
        }
        finally {
            warnSpy.mockRestore();
        }
    });

    it('should fail when all area lights are without a state', async () => {
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        try {
            await expect(initConfig({ area: 'All Disabled' })).rejects.toThrow("Area 'All Disabled' has no light entities.");
        }
        finally {
            warnSpy.mockRestore();
        }
    });

    it('should load area lights, title and scenes', async () => {
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        try {
            const { config } = await initConfig({ area: 'Living Room' });

            expect(config.getEntities().getIdList()).toStrictEqual(['light.living_1', 'light.living_2']);
            expect(config.title).toBe('Living Room');
            expect(config.scenes.map(s => s.entity)).toStrictEqual(['scene.living_relax', 'scene.living_bright']);
            expect(warnSpy).not.toHaveBeenCalled();
        }
        finally {
            warnSpy.mockRestore();
        }
    });

    it('should load label lights, title and icon, but no scenes', async () => {
        const { config } = await initConfig({ label: 'Party' });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.party_1', 'light.living_1']);
        expect(config.title).toBe('Party Lights');
        expect(config.icon).toBe('mdi:party-popper');
        expect(config.scenes).toStrictEqual([]);
    });

    it.each<[HueLikeLightCardConfigInterface, PresetTargets]>([
        [{ area: 'Living Room' }, { area_id: 'living_room' }],
        [{ area: 'living_room' }, { area_id: 'living_room' }],
        [{ floor: 'Ground Floor' }, { floor_id: 'ground_floor' }],
        [{ label: 'Party' }, { label_id: 'party' }],
        [{ entity: 'light.a' }, { entity_id: ['light.a'] }],
        [{ entity: 'light.a', entities: ['light.b', 'light.a'], area: 'Living Room', label: 'Party' }, { entity_id: ['light.a', 'light.b'], area_id: 'living_room', label_id: 'party' }]
    ])('should activate presets on everything from the config, groups by their ids (%j)', async (plainConfig, targets) => {
        const { config } = await initConfig(plainConfig);

        expect(config.getPresetTargets()).toStrictEqual(targets);
    });

    it('should not set icon when label has none', async () => {
        const { config } = await initConfig({ label: 'No Icon' });

        expect(config.icon).toBeUndefined();
    });

    it('should keep title and icon from config', async () => {
        const { config } = await initConfig({ label: 'Party', title: 'My title', icon: 'mdi:lamp' });

        expect(config.title).toBe('My title');
        expect(config.icon).toBe('mdi:lamp');
    });

    it.each([false, true])('should tell when the loading of the scenes ends (failed: %s)', async isFailed => {
        const { hass } = createHass();
        const getArea = jest.spyOn(HassWsClient.prototype, 'getArea').mockImplementation(async () => {
            if (isFailed)
                throw new Error('WS failure');
            return 'living_room';
        });
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

        const config = new HueLikeLightCardConfig({ entity: 'light.living_1' });
        await config.init(hass);
        expect(config.scenes).toHaveLength(0);
        await config.scenesLoaded;
        expect(config.scenes).toHaveLength(isFailed ? 0 : 2);

        getArea.mockRestore();
        consoleError.mockRestore();
    });

    it('should sort group scenes by sceneOrder', async () => {
        const { config } = await initConfig({ floor: 'Ground Floor', sceneOrder: SceneOrder.NameAsc });

        expect(config.scenes.map(s => s.entity)).toStrictEqual(['scene.floor_a', 'scene.floor_b']);
    });

    it.each([
        { sceneOrder: SceneOrder.Default, expected: ['scene.1', 'scene.2', 'scene.3', 'scene.4'] },
        { sceneOrder: SceneOrder.NameAsc, expected: ['scene.4', 'scene.2', 'scene.1', 'scene.3'] },
        { sceneOrder: SceneOrder.NameDesc, expected: ['scene.3', 'scene.1', 'scene.2', 'scene.4'] }
    ])('should sort scenes by their name, not by id ($sceneOrder)', ({ sceneOrder, expected }) => {
        const names: Record<string, string> = { 'scene.1': 'Relax', 'scene.2': 'energize', 'scene.4': 'Bright' };
        const { hass } = createHass();
        Object.assign(hass, {
            states: Object.fromEntries(Object.entries(names).map(([id, name]) => [id, { attributes: { friendly_name: name } }])),
            entities: { 'scene.3': {} } // not loaded yet - sorted by its id
        });
        const config = new HueLikeLightCardConfig({ entity: 'light.a', sceneOrder });

        config['setLoadedScenes'](hass, ['scene.1', 'scene.2', 'scene.3', 'scene.4']);

        expect(config.scenes.map(s => s.entity)).toStrictEqual(expected);
    });

    it.each([
        { language: 'cs', expected: ['scene.1', 'scene.2'] },
        { language: 'en', expected: ['scene.2', 'scene.1'] }
    ])('should sort scene names by the language of the user ($language)', ({ language, expected }) => {
        const { hass } = createHass();
        Object.assign(hass, {
            locale: { language },
            states: { 'scene.1': { attributes: { friendly_name: 'Cukrárna' } }, 'scene.2': { attributes: { friendly_name: 'Čajovna' } } }
        });
        const config = new HueLikeLightCardConfig({ entity: 'light.a', sceneOrder: SceneOrder.NameAsc });

        config['setLoadedScenes'](hass, ['scene.1', 'scene.2']);

        expect(config.scenes.map(s => s.entity)).toStrictEqual(expected);
    });

    it('should not use group scenes when other entities are outside the group', async () => {
        const { config } = await initConfig({ entity: 'light.other', area: 'Living Room' });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.other', 'light.living_1', 'light.living_2']);
        expect(config.scenes).toStrictEqual([]);
    });

    it('should use group scenes when other entities are inside the group', async () => {
        const { config } = await initConfig({ entity: 'light.living_2', area: 'Living Room' });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.living_2', 'light.living_1']);
        expect(config.scenes.map(s => s.entity)).toStrictEqual(['scene.living_relax', 'scene.living_bright']);
    });

    it.each([
        { name: 'HA is running', state: 'RUNNING', expected: ['scene.mine', 'scene.tap', 'scene.hold', 'scene.switch'] },
        { name: 'HA is starting', state: 'STARTING', expected: [] }
    ])('should report scenes from config that do not exist ($name)', async ({ state, expected }) => {
        const { hass } = createHass();
        Object.assign(hass, { config: { state }, entities: { 'scene.late': { entity_id: 'scene.late' } } });
        const config = new HueLikeLightCardConfig({
            sceneProvider: [],
            area: 'Living Room',
            scenes: ['scene.mine', 'scene.living_relax', 'scene.late'],
            switchOnScene: 'scene.switch',
            tap_action: { action: 'scene', scene: 'scene.tap' },
            on_hold_action: { action: 'scene', scene: 'scene.hold' },
            double_tap_action: { action: 'scene', scene: 'scene.mine' },
            off_hold_action: { action: 'more-info' }
        });
        await config.init(hass);

        expect(config.getNotFoundSceneIds(hass)).toStrictEqual(expected);
    });

    it('should report no scenes when all of them exist', async () => {
        const { hass } = createHass();
        Object.assign(hass, { config: { state: 'RUNNING' }, entities: {} });
        const config = new HueLikeLightCardConfig({ sceneProvider: [], area: 'Living Room', switchOnScene: 'scene.living_bright' });
        await config.init(hass);

        expect(config.getNotFoundSceneIds(hass)).toStrictEqual([]);
    });

    it('should keep scenes from config', async () => {
        const { config } = await initConfig({ area: 'Living Room', scenes: ['scene.mine'] });

        expect(config.scenes.map(s => s.entity)).toStrictEqual(['scene.mine']);
    });

    it.each([
        [['scene.mine'], ['scene.mine']],
        [[], []]
    ])('should load floor lights when scenes %p are configured', async (scenes, expectedScenes) => {
        const { hass } = createHass();
        const config = new HueLikeLightCardConfig({ sceneProvider: [], floor: 'Ground Floor', scenes });

        expect(config.isInitialized).toBe(false);

        await config.init(hass);

        expect(config.getEntities().getIdList()).toStrictEqual(['light.floor_1', 'light.floor_2']);
        expect(config.scenes.map(s => s.entity)).toStrictEqual(expectedScenes);
    });

    it('should combine floor, area and label in this order with title from floor', async () => {
        const { config } = await initConfig({ label: 'Party', area: 'Living Room', floor: 'Ground Floor' });

        expect(config.getEntities().getIdList()).toStrictEqual([
            'light.floor_1', 'light.floor_2', 'light.living_1', 'light.living_2', 'light.party_1'
        ]);
        expect(config.title).toBe('Ground Floor');
        // floor scenes are used, because the floor was the only source when it was loaded
        expect(config.scenes.map(s => s.entity)).toStrictEqual(['scene.floor_b', 'scene.floor_a']);
    });

    it('should not call WS without floor, area and label', async () => {
        const { config, sendMessagePromise } = await initConfig({ entity: 'light.test' });

        expect(config.isInitialized).toBe(true);
        expect(sendMessagePromise).not.toHaveBeenCalled();
    });

    it('should load group lights only once when init is called twice', async () => {
        const { hass, sendMessagePromise } = createHass();
        const config = new HueLikeLightCardConfig({ sceneProvider: [], floor: 'Ground Floor', label: 'Party' });

        await config.init(hass);
        const callCount = sendMessagePromise.mock.calls.length;
        await config.init(hass);

        expect(sendMessagePromise).toHaveBeenCalledTimes(callCount);
        expect(config.getEntities().getIdList()).toStrictEqual([
            'light.floor_1', 'light.floor_2', 'light.party_1', 'light.living_1'
        ]);
    });

    it.each([
        [{ floor: 'Basement' }, 'Floor \'Basement\' does not exist.'],
        [{ area: 'Garage' }, 'Area \'Garage\' does not exist.'],
        [{ label: 'Unknown' }, 'Label \'Unknown\' does not exist.'],
        [{ floor: 'Empty Floor' }, 'Floor \'Empty Floor\' has no light entities.'],
        [{ area: 'Empty Area' }, 'Area \'Empty Area\' has no light entities.'],
        [{ label: 'Empty Label' }, 'Label \'Empty Label\' has no light entities.'],
        [{ floor: 'Broken' }, 'Cannot load entities from floor \'Broken\'. See console for more info.'],
        [{ label: 'No Icon', area: 'Broken' }, 'Cannot load entities from area \'Broken\'. See console for more info.'],
        [{ label: 'Broken' }, 'Cannot load entities from label \'Broken\'. See console for more info.']
    ])('should throw user-friendly error for %p', async (plainConfig, message) => {
        const { hass } = createHass();
        const config = new HueLikeLightCardConfig({ sceneProvider: [], ...plainConfig });
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

        await expect(config.init(hass)).rejects.toThrow(message);

        consoleError.mockRestore();
    });
});

describe('Config init with expandGroups', () => {
    let warnSpy: jest.SpyInstance;
    beforeEach(() => warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined));
    afterEach(() => warnSpy.mockRestore());

    const initGroups = async (plainConfig: HueLikeLightCardConfigInterface, groups: Record<string, Record<string, unknown>>) => {
        const { hass } = createHass();
        Object.entries(groups).forEach(([id, attributes]) =>
            hass.states[id] = { entity_id: id, state: 'on', attributes } as unknown as HomeAssistant['states'][string]);
        const config = new HueLikeLightCardConfig({ sceneProvider: [], scenes: [], expandGroups: true, ...plainConfig });
        await config.init(hass);
        return config;
    };
    const living = { entity_id: ['light.living_1', 'light.living_2'] };

    it('should replace groups by their lights, each of them once', async () => {
        const config = await initGroups({ entity: 'light.house', entities: ['light.floor_1', 'light.living'] }, {
            'light.house': { entity_id: ['light.living', 'light.party_1'] },
            'light.living': living
        });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.living_1', 'light.living_2', 'light.party_1', 'light.floor_1']);
        expect(warnSpy).not.toHaveBeenCalled();
    });

    it('should not expand groups by default and never the groupEntity', async () => {
        const groups = { 'light.living': living };
        const unset = await initGroups({ entity: 'light.living', expandGroups: undefined }, groups);
        const set = await initGroups({ entity: 'light.living', groupEntity: 'light.living' }, groups);

        expect(unset.getEntities().getIdList()).toStrictEqual(['light.living']);
        expect(set.groupEntity).toBe('light.living');
    });

    it('should activate presets on the lights of the groups and on the whole area', async () => {
        const config = await initGroups({ entity: 'light.house', area: 'Living Room' }, { 'light.house': { entity_id: ['light.floor_1', 'light.floor_2'] } });

        expect(config.getPresetTargets()).toStrictEqual({ entity_id: ['light.floor_1', 'light.floor_2'], area_id: 'living_room' });
    });

    it('should know the entities before the groups were replaced', async () => {
        const config = await initGroups({ entity: 'light.living', entities: ['light.party_1', 'light.living'] }, { 'light.living': living });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.living_1', 'light.living_2', 'light.party_1']);
        expect(config.getOriginalEntityIds()).toStrictEqual(['light.living', 'light.party_1']);
    });

    it('should know the entities of a label before the groups were replaced', async () => {
        const config = await initGroups({ entity: 'light.floor_1', label: 'Party' }, { 'light.party_1': living });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.floor_1', 'light.living_1', 'light.living_2']);
        expect(config.getOriginalEntityIds()).toStrictEqual(['light.floor_1', 'light.party_1', 'light.living_1']);
    });

    it('should detect scenes from the area of the group, not from the areas of its lights', async () => {
        const getArea = jest.spyOn(HassWsClient.prototype, 'getArea').mockImplementation(async id => `area of ${id}`);
        const getScenes = jest.spyOn(HassWsClient.prototype, 'getScenes').mockImplementation(async area => [`scene.${area}`]);

        try {
            const config = await initGroups({ entity: 'light.living', scenes: undefined, sceneProvider: SceneProvider.HaScenes }, { 'light.living': living });
            await new Promise(resolve => setTimeout(resolve)); // the scenes are loaded in the background

            expect(config.scenes.map(s => s.entity)).toStrictEqual(['scene.area of light.living']);
        }
        finally {
            getArea.mockRestore();
            getScenes.mockRestore();
        }
    });

    it('should keep title and icon of a light configured next to its group', async () => {
        const config = await initGroups({ entities: [{ entity: 'light.living', title: 'Group' }, { entity: 'light.living_2', title: 'Lamp', icon: 'mdi:lamp' }] },
            { 'light.living': living });
        const entities = config.getEntities();

        expect(entities.getIdList()).toStrictEqual(['light.living_1', 'light.living_2']);
        expect(entities.getConfig('light.living_1').title).toBeUndefined();
        expect(entities.getConfig('light.living_2').title).toBe('Lamp');
        expect(entities.getConfig('light.living_2').icon).toBe('mdi:lamp');
    });

    it('should expand groups of an area and use its scenes', async () => {
        const config = await initGroups({ area: 'Living Room', scenes: undefined }, { 'light.living_1': { entity_id: ['light.living_2', 'light.party_1'] } });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.living_2', 'light.party_1']);
        expect(config.scenes.map(s => s.entity)).toStrictEqual(['scene.living_relax', 'scene.living_bright']);
    });

    it('should skip lights without a state and warn', async () => {
        const config = await initGroups({ entity: 'light.group' }, { 'light.group': { entity_id: ['light.living_1', 'light.disabled_1'] } });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.living_1']);
        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0][0]).toContain("Group 'light.group': skipping entities without a state (disabled?): light.disabled_1");
    });

    it.each([
        { name: 'without members', groups: { 'light.group': { is_hue_group: true } } },
        { name: 'with an empty list of members', groups: { 'light.group': { is_hue_group: true, entity_id: [] } } },
        { name: 'with only itself', groups: { 'light.group': { entity_id: ['light.group'] } } },
        { name: 'in a circle', groups: { 'light.group': { entity_id: ['light.other'] }, 'light.other': { entity_id: ['light.group'] } } }
    ])('should keep a group $name as a light and warn', async ({ groups }) => {
        const config = await initGroups({ entity: 'light.group' }, groups as unknown as Record<string, Record<string, unknown>>);

        expect(config.getEntities().getIdList()).toStrictEqual(['light.group']);
        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0][0]).toContain("Group 'light.group' can't be expanded");
    });

    it('should keep a group with only disabled lights as a light', async () => {
        const config = await initGroups({ entity: 'light.group' }, { 'light.group': { entity_id: ['light.disabled_1'] } });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.group']);
        expect(warnSpy).toHaveBeenCalledTimes(2);
        expect(warnSpy.mock.calls[1][0]).toContain('none of its lights is available');
    });

    it('should keep a nested group without known members as a light and warn once', async () => {
        const nested = { entity_id: ['light.living_1', 'light.nested'] };
        const config = await initGroups({ entities: ['light.group_1', 'light.group_2'] },
            { 'light.group_1': nested, 'light.group_2': nested, 'light.nested': { is_hue_group: true } });

        expect(config.getEntities().getIdList()).toStrictEqual(['light.living_1', 'light.nested']);
        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0][0]).toContain("Group 'light.nested' can't be expanded");
    });

    it.each([
        [{ floor: 'Ground Floor' }, 'light.floor_1', 'light.floor_2'],
        [{ label: 'Party' }, 'light.party_1', 'light.living_1']
    ])('should expand groups of %p', async (plainConfig, group, light) => {
        const config = await initGroups(plainConfig, { [group]: { entity_id: [light, 'light.living_2'] } });

        expect(config.getEntities().getIdList()).toStrictEqual([light, 'light.living_2']);
    });
});
