import { HomeAssistant } from '../src/ha/types';
import { AreaLightController } from '../src/core/area-light-controller';
import { Color } from '../src/core/colors/color';
import { LightController } from '../src/core/light-controller';
import { Consts } from '../src/types/consts';
import { SceneConfig, SceneData } from '../src/types/types-config';
import { HassLightEntityFeature } from '../src/types/types-hass';

/** Creates hass with given light states, callService returns a promise resolved by the test (one per call). */
function createHass(states: Record<string, { state: 'on' | 'off', brightness?: number, hueGroup?: boolean, supportedFeatures?: number }>) {
    const calls: { data: Record<string, unknown>, resolve: () => void }[] = [];
    const hassStates: Record<string, unknown> = {};
    Object.entries(states).forEach(([entityId, s]) => {
        hassStates[entityId] = {
            entity_id: entityId,
            state: s.state,
            attributes: { brightness: s.brightness, supported_color_modes: ['hs', 'color_temp'], is_hue_group: s.hueGroup, supported_features: s.supportedFeatures }
        };
    });

    const callService = jest.fn((...args: unknown[]) =>
        new Promise<void>(resolve => calls.push({ data: args[2] as Record<string, unknown>, resolve })));

    const hass = { states: hassStates, callService } as unknown as HomeAssistant;
    return { hass, calls, callService };
}

/** @returns whether the promise is settled after all microtasks ran. */
async function isSettled(promise: Promise<void>) {
    let settled = false;
    promise.then(() => settled = true);
    await new Promise(resolve => setTimeout(resolve));
    return settled;
}

describe('Entity missing from the states', () => {
    const createStartingHass = (state: string, registered: string[] = [], states: Parameters<typeof createHass>[0] = {}) => ({
        ...createHass(states).hass,
        config: { state },
        entities: Object.fromEntries(registered.map(id => [id, { entity_id: id }]))
    }) as unknown as HomeAssistant;

    it('should be unavailable until its state comes', () => {
        const light = new LightController('light.late');

        expect(() => light.hass = createStartingHass('NOT_RUNNING')).not.toThrow();
        expect(light.isUnavailable()).toBe(true);
        expect(light.isOn()).toBe(false);
        expect(light.getTitle().resolveToString()).toBe('light.late');

        light.hass = createStartingHass('RUNNING', [], { 'light.late': { state: 'on', brightness: 255 } });
        expect(light.isUnavailable()).toBe(false);
        expect(light.isOn()).toBe(true);
        expect(light.isNotFound()).toBe(false);
    });

    it.each([
        { name: 'registered, HA is running', state: 'RUNNING', registered: ['light.late'], expected: false },
        { name: 'not registered, HA is loading', state: 'NOT_RUNNING', registered: [], expected: false },
        { name: 'not registered, HA is starting', state: 'STARTING', registered: [], expected: false },
        { name: 'not registered, HA is running', state: 'RUNNING', registered: [], expected: true }
    ])('should tell a not loaded entity from a wrong one ($name)', ({ state, registered, expected }) => {
        const light = new LightController('light.late');
        light.hass = createStartingHass(state, registered);

        expect(light.isNotFound()).toBe(expected);
    });

    it('should wait for the entity registry', () => {
        const light = new LightController('light.late');
        light.hass = { ...createStartingHass('RUNNING'), entities: null } as unknown as HomeAssistant;

        expect(light.isNotFound()).toBe(false);
    });

    it('should report all wrong entities of an area controller, each of them once', () => {
        const hass = createStartingHass('RUNNING', ['light.nf_late'], { 'light.nf_ok': { state: 'on', brightness: 255 } });
        const area = new AreaLightController(hass, ['light.nf_ok', 'light.nf_late', 'light.nf_wrong'], new Color(255, 255, 255), 'light.nf_group', ['light.nf_wrong', 'light.nf_title']);
        area.hass = hass;

        expect(area.getNotFoundEntityIds()).toStrictEqual(['light.nf_wrong', 'light.nf_title', 'light.nf_group']);
        expect(area.isOn()).toBe(false); // state of the group
    });
});

describe('LightController', () => {
    it('should resolve setBrightnessValue after the service call is confirmed', async () => {
        const { hass, calls } = createHass({ 'light.ctrl_brightness': { state: 'on', brightness: 255 } });
        const light = new LightController('light.ctrl_brightness');
        light.hass = hass;

        const promise = light.setBrightnessValue(50);

        expect(light.brightnessValue).toBe(50);
        expect(calls.length).toBe(1);
        expect(calls[0].data).toEqual({ entity_id: 'light.ctrl_brightness', brightness: 128 });
        expect(await isSettled(promise)).toBe(false);

        calls[0].resolve();
        expect(await isSettled(promise)).toBe(true);
    });

    it('should not set color temperature under the valid minimum', () => {
        const { hass, calls } = createHass({ 'light.ctrl_invalid_min': { state: 'on', brightness: 255 } });
        hass.states['light.ctrl_invalid_min'].attributes['min_color_temp_kelvin'] = 15;
        const light = new LightController('light.ctrl_invalid_min');
        light.hass = hass;

        light.setColorTemp(1500);

        expect(calls[0].data).toEqual({ entity_id: 'light.ctrl_invalid_min', color_temp_kelvin: 2000 });
    });

    it('should resolve setColorTemp and setColor after the service call is confirmed', async () => {
        const { hass, calls } = createHass({ 'light.ctrl_color': { state: 'on', brightness: 255 } });
        const light = new LightController('light.ctrl_color');
        light.hass = hass;

        const tempPromise = light.setColorTemp(3000);
        const colorPromise = light.setColor(new Color(255, 0, 0));

        expect(calls.length).toBe(2);
        expect(await isSettled(tempPromise)).toBe(false);
        expect(await isSettled(colorPromise)).toBe(false);

        calls.forEach(c => c.resolve());
        expect(await isSettled(tempPromise)).toBe(true);
        expect(await isSettled(colorPromise)).toBe(true);
    });

    it('should resolve immediately for a switch without calling a service', async () => {
        const { hass, callService } = createHass({ 'switch.ctrl_switch': { state: 'on' } });
        const light = new LightController('switch.ctrl_switch');
        light.hass = hass;

        expect(await isSettled(light.setBrightnessValue(50))).toBe(true);
        expect(callService).not.toHaveBeenCalled();
    });
});

describe('AreaLightController', () => {
    it('should resolve setBrightnessValue after all lights confirmed', async () => {
        const { hass, calls } = createHass({
            'light.area_a': { state: 'on', brightness: 255 },
            'light.area_b': { state: 'on', brightness: 128 }
        });
        const area = new AreaLightController(hass, ['light.area_a', 'light.area_b'], new Color(255, 255, 255));
        area.hass = hass;

        const promise = area.setBrightnessValue(30);

        expect(calls.length).toBe(2);
        calls[0].resolve();
        expect(await isSettled(promise)).toBe(false);

        calls[1].resolve();
        expect(await isSettled(promise)).toBe(true);
    });

    it('should only call the single lit light and resolve after its confirmation', async () => {
        const { hass, calls } = createHass({
            'light.area_single_a': { state: 'on', brightness: 255 },
            'light.area_single_b': { state: 'off' }
        });
        const area = new AreaLightController(hass, ['light.area_single_a', 'light.area_single_b'], new Color(255, 255, 255));
        area.hass = hass;

        const promise = area.setBrightnessValue(30);

        expect(calls.length).toBe(1);
        expect(calls[0].data.entity_id).toBe('light.area_single_a');
        expect(await isSettled(promise)).toBe(false);

        calls[0].resolve();
        expect(await isSettled(promise)).toBe(true);
    });

    it('should resolve setBrightnessValue after all lights confirmed when all are off', async () => {
        const { hass, calls } = createHass({
            'light.area_off_a': { state: 'off' },
            'light.area_off_b': { state: 'off' }
        });
        const area = new AreaLightController(hass, ['light.area_off_a', 'light.area_off_b'], new Color(255, 255, 255));
        area.hass = hass;

        const promise = area.setBrightnessValue(30);

        expect(calls.length).toBe(2);
        calls[0].resolve();
        expect(await isSettled(promise)).toBe(false);

        calls[1].resolve();
        expect(await isSettled(promise)).toBe(true);
    });
});

describe('Turn on with a scene', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('should only activate the scene and leave the state of the lights to Home Assistant', () => {
        const { hass, callService } = createHass({
            'light.scene_a': { state: 'off' },
            'light.scene_b': { state: 'off' },
            'switch.scene_c': { state: 'off' }
        });
        const area = new AreaLightController(hass, ['light.scene_a', 'light.scene_b', 'switch.scene_c'], new Color(255, 255, 255));
        area.hass = hass;

        area.turnOn('scene.test');

        expect(callService.mock.calls).toEqual([['scene', 'turn_on', { entity_id: 'scene.test' }]]);
        expect(area.getLitLights()).toEqual([]);
    });

    it('should change brightness only of the lights turned on by the scene', () => {
        const { hass, calls } = createHass({
            'light.scene_lit': { state: 'off' },
            'light.scene_unlit': { state: 'off' }
        });
        const area = new AreaLightController(hass, ['light.scene_lit', 'light.scene_unlit'], new Color(255, 255, 255));
        area.hass = hass;

        area.turnOn('scene.test');
        // Home Assistant sends only the changed light - the object of the other one stays the same
        const litState = createHass({ 'light.scene_lit': { state: 'on', brightness: 128 } }).hass.states;
        area.hass = { ...hass, states: { ...hass.states, ...litState } } as HomeAssistant;
        area.setBrightnessValue(20);

        expect(calls.slice(1).map(c => c.data)).toEqual([{ entity_id: 'light.scene_lit', brightness: 51 }]);
    });

    it('should not change the state of the group entity before Home Assistant confirms it', () => {
        const { hass, callService } = createHass({
            'light.scene_group': { state: 'off' },
            'light.scene_member': { state: 'off' }
        });
        const area = new AreaLightController(hass, ['light.scene_member'], new Color(255, 255, 255), 'light.scene_group');
        area.hass = hass;

        area.turnOn('scene.test');

        expect(callService.mock.calls).toEqual([['scene', 'turn_on', { entity_id: 'scene.test' }]]);
        expect(hass.states['light.scene_group'].state).toBe('off');
    });

    it('should only activate the scene on a single light', () => {
        const { hass, callService } = createHass({ 'light.scene_single': { state: 'off' } });
        const light = new LightController('light.scene_single');
        light.hass = hass;

        light.turnOn('scene.test');

        expect(callService.mock.calls).toEqual([['scene', 'turn_on', { entity_id: 'scene.test' }]]);
        expect(light.isOn()).toBe(false);
    });

    it('should drop the brightness preview when a scene is activated', () => {
        const { hass } = createHass({
            'light.scene_preview_a': { state: 'on', brightness: 255 },
            'light.scene_preview_b': { state: 'on', brightness: 255 }
        });
        const area = new AreaLightController(hass, ['light.scene_preview_a'], new Color(255, 255, 255));
        area.hass = hass;
        const light = new LightController('light.scene_preview_b');
        light.hass = hass;

        [area, light].forEach(ctrl => {
            ctrl.previewBrightnessValue(30);
            ctrl.turnOn('scene.test');

            expect(ctrl.brightnessValue).toBe(100);
        });
    });

    it('should turn on all lights that are off without a scene', () => {
        const { hass, calls } = createHass({
            'light.no_scene_a': { state: 'off' },
            'light.no_scene_b': { state: 'on', brightness: 255 },
            'light.no_scene_c': { state: 'off' }
        });
        const area = new AreaLightController(hass, ['light.no_scene_a', 'light.no_scene_b', 'light.no_scene_c'], new Color(255, 255, 255));
        area.hass = hass;

        area.turnOn();

        expect(calls.map(c => c.data.entity_id)).toEqual(['light.no_scene_a', 'light.no_scene_c']);
        expect(area.getLitLights().length).toBe(3);
    });
});

describe('Assumed state after activating a scene', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    /** Creates area with lights (and group) that are off and activates a scene with given brightness. */
    const activateScene = (name: string, sceneBrightness?: number, withGroup = false) => {
        const ids = { a: `light.${name}_a`, b: `light.${name}_b`, group: `light.${name}_group` };
        const created = createHass({ [ids.a]: { state: 'off' }, [ids.b]: { state: 'off' }, [ids.group]: { state: 'off' } });
        let hass = created.hass;
        (hass.states as Record<string, unknown>)['scene.test'] = { attributes: { brightness: sceneBrightness } };

        const area = new AreaLightController(hass, [ids.a, ids.b], new Color(1, 2, 3), withGroup ? ids.group : undefined);
        area.hass = hass;
        const onChange = jest.fn();
        area.registerOnPropertyChanged('test', onChange);
        area.turnOn('scene.test');

        /** Home Assistant sends the light as on. */
        const confirmOn = (id: string) => {
            hass = { ...hass, states: { ...hass.states, ...createHass({ [id]: { state: 'on', brightness: 204 } }).hass.states } } as HomeAssistant;
            area.hass = hass;
        };
        const getDescription = () => area.getDescription(undefined).resolveToString(hass);
        return { area, ids, onChange, confirmOn, getDescription, calls: created.calls };
    };

    it('should show the area as on with the brightness of the scene, but not its lights', () => {
        const { area, ids, onChange, getDescription } = activateScene('assumed_show', 128);

        expect(area.isWaitingForScene()).toBe(true);
        expect(area.isOn()).toBe(true);
        expect(area.isOff()).toBe(false);
        expect(area.brightnessValue).toBe(50);
        expect(area.getBackground()?.getAverageColor().toString()).toBe(new Color(1, 2, 3).toString());
        expect(getDescription()).toBe('Turning on...');
        expect(area.getLitLights()).toEqual([]);
        expect(area.getMoreInfoEntityId()).toBe(ids.a);
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('should assume full brightness when the scene has none', () => {
        expect(activateScene('assumed_full').area.brightnessValue).toBe(100);
    });

    it('should use the real state as soon as Home Assistant sends it', () => {
        const { area, ids, onChange, confirmOn, getDescription } = activateScene('assumed_confirm', 128);

        confirmOn(ids.b);

        expect(area.isWaitingForScene()).toBe(false);
        expect(area.brightnessValue).toBe(80);
        expect(getDescription()).toBe('1 light is on');
        expect(onChange).toHaveBeenCalledTimes(2);
        expect(jest.getTimerCount()).toBe(0);
    });

    it('should go back to the state from Home Assistant when it sends nothing', () => {
        const { area, onChange } = activateScene('assumed_timeout', 128);

        jest.advanceTimersByTime(Consts.AssumedStateTimeout - 1);
        expect(area.isOn()).toBe(true);
        jest.advanceTimersByTime(1);

        expect(area.isOn()).toBe(false);
        expect(area.brightnessValue).toBe(0);
        expect(onChange).toHaveBeenCalledTimes(2);
    });

    it('should stay on until also the group entity is on', () => {
        const { area, ids, confirmOn } = activateScene('assumed_group', 128, true);

        confirmOn(ids.a);
        expect(area.isOn()).toBe(true);
        expect(area.isWaitingForScene()).toBe(true);

        confirmOn(ids.group);
        expect(area.isOn()).toBe(true);
        expect(area.isWaitingForScene()).toBe(false);
    });

    it('should turn off all lights when turned off before the real state is known', () => {
        const { area, ids, calls } = activateScene('assumed_off', 128);

        area.turnOff();

        expect(area.isOn()).toBe(false);
        expect(calls.slice(1).map(c => c.data.entity_id)).toEqual([ids.a, ids.b]);
        expect(jest.getTimerCount()).toBe(0);
    });

    it('should turn off only the group entity when turned off before the real state is known', () => {
        const { area, ids, calls } = activateScene('assumed_group_off', 128, true);

        area.turnOff();

        expect(area.isOn()).toBe(false);
        expect(calls.slice(1).map(c => c.data.entity_id)).toEqual([ids.group]);
    });

    it('should ignore brightness changes until the real state is known', () => {
        const { area, ids, confirmOn, calls } = activateScene('assumed_brightness', 128);

        area.setBrightnessValue(20);
        expect(calls).toHaveLength(1); // only the scene
        expect(area.brightnessValue).toBe(50);

        confirmOn(ids.b);
        area.setBrightnessValue(20);
        expect(calls.slice(1).map(c => c.data)).toEqual([{ entity_id: ids.b, brightness: 51 }]);
    });

    it('should not notify an unregistered listener', () => {
        const { area, onChange } = activateScene('assumed_unregister', 128);
        area.unregisterOnPropertyChanged('test');

        jest.advanceTimersByTime(Consts.AssumedStateTimeout);

        expect(area.isOn()).toBe(false);
        expect(onChange).toHaveBeenCalledTimes(1); // only the start of the assumed state
    });
});

describe('SceneData of a scene without a state', () => {
    const createScene = (title?: string) => {
        const config = new SceneConfig('scene.missing');
        config.title = title;
        const scene = new SceneData(config);
        scene.hass = { states: {} } as unknown as HomeAssistant;
        return scene;
    };

    it('should have no title, picture and brightness', async () => {
        const scene = createScene();

        expect(scene.getTitle('Card')).toBeUndefined();
        expect(scene.getPicture()).toBeUndefined();
        expect(scene.getIcon('mdi:palette')).toBe('mdi:palette');
        expect(scene.getBrightnessValue()).toBeNull();
        await expect(scene.getAccentColor()).resolves.toBeUndefined();
    });

    it('should keep the title from config', () => {
        expect(createScene('Mine').getTitle('Card')).toBe('Mine');
    });
});

describe('SceneData.getBrightnessValue', () => {
    it.each([[255, 100], [128, 50], [0, 0], [null, null], [undefined, null]])('should convert scene brightness %p to %p', (brightness, expected) => {
        const scene = new SceneData('scene.test');
        scene.hass = { states: { 'scene.test': { attributes: { brightness } } } } as unknown as HomeAssistant;

        expect(scene.getBrightnessValue()).toBe(expected);
    });
});

describe('Live update min interval', () => {
    it('should use the default interval for a regular light', () => {
        const { hass } = createHass({ 'light.interval_regular': { state: 'on', brightness: 255 } });
        const light = new LightController('light.interval_regular');
        light.hass = hass;

        expect(light.liveUpdateMinInterval).toBe(Consts.LiveUpdateMinInterval);
    });

    it('should use the Hue group interval for a Hue room or zone', () => {
        const { hass } = createHass({ 'light.interval_hue_group': { state: 'on', brightness: 255, hueGroup: true } });
        const light = new LightController('light.interval_hue_group');
        light.hass = hass;

        expect(light.liveUpdateMinInterval).toBe(Consts.LiveUpdateHueGroupMinInterval);
    });

    it('should use the default interval when is_hue_group is false', () => {
        const { hass } = createHass({ 'light.interval_not_group': { state: 'on', brightness: 255, hueGroup: false } });
        const light = new LightController('light.interval_not_group');
        light.hass = hass;

        expect(light.liveUpdateMinInterval).toBe(Consts.LiveUpdateMinInterval);
    });

    it('should use the default interval before hass is set', () => {
        const light = new LightController('light.interval_no_hass');

        expect(light.liveUpdateMinInterval).toBe(Consts.LiveUpdateMinInterval);
    });

    it('should use the slowest interval of all lights in an area', () => {
        const { hass } = createHass({
            'light.interval_area_regular': { state: 'on', brightness: 255 },
            'light.interval_area_group': { state: 'on', brightness: 255, hueGroup: true }
        });
        const mixed = new AreaLightController(hass, ['light.interval_area_regular', 'light.interval_area_group'], new Color(255, 255, 255));
        mixed.hass = hass;
        const regular = new AreaLightController(hass, ['light.interval_area_regular'], new Color(255, 255, 255));
        regular.hass = hass;

        expect(mixed.liveUpdateMinInterval).toBe(Consts.LiveUpdateHueGroupMinInterval);
        expect(regular.liveUpdateMinInterval).toBe(Consts.LiveUpdateMinInterval);
    });
});

describe('Live update transition', () => {
    const flashFeature = 8; // HA LightEntityFeature.FLASH
    const transitionFeature = HassLightEntityFeature.Transition | flashFeature;

    it('should send a live update interval longer than the default transition as transition', () => {
        const { hass, calls } = createHass({ 'light.transition_long': { state: 'on', brightness: 255, supportedFeatures: transitionFeature } });
        const light = new LightController('light.transition_long');
        light.hass = hass;

        light.setBrightnessValue(50, 1000);
        light.setColorTemp(3000, 1000);
        light.setColor(new Color(255, 0, 0), 1000);

        expect(calls.map(c => c.data.transition)).toEqual([1, 1, 1]);
    });

    it('should send the transition in seconds', () => {
        const { hass, calls } = createHass({ 'light.transition_seconds': { state: 'on', brightness: 255, supportedFeatures: transitionFeature } });
        const light = new LightController('light.transition_seconds');
        light.hass = hass;

        light.setBrightnessValue(50, 500);

        expect(calls[0].data.transition).toBe(0.5);
    });

    it('should not send transition without a live update interval or with a short one', () => {
        const { hass, calls } = createHass({ 'light.transition_short': { state: 'on', brightness: 255, supportedFeatures: transitionFeature } });
        const light = new LightController('light.transition_short');
        light.hass = hass;

        light.setBrightnessValue(50);
        light.setBrightnessValue(50, Consts.LiveUpdateDefaultTransition);
        light.setColor(new Color(255, 0, 0), Consts.LiveUpdateMinInterval);

        expect(calls.every(c => !('transition' in c.data))).toBe(true);
    });

    it('should not send transition when the light does not support it', () => {
        const { hass, calls } = createHass({ 'light.transition_unsupported': { state: 'on', brightness: 255, supportedFeatures: flashFeature } });
        const light = new LightController('light.transition_unsupported');
        light.hass = hass;

        light.setBrightnessValue(50, 1000);

        expect(calls[0].data).toEqual({ entity_id: 'light.transition_unsupported', brightness: 128 });
    });

    it('should pass the live update interval of an area to all its lights', () => {
        const { hass, calls } = createHass({
            'light.transition_area_a': { state: 'on', brightness: 255, supportedFeatures: transitionFeature },
            'light.transition_area_b': { state: 'on', brightness: 128 }
        });
        const area = new AreaLightController(hass, ['light.transition_area_a', 'light.transition_area_b'], new Color(255, 255, 255));
        area.hass = hass;

        area.setBrightnessValue(30, 1000);

        expect(calls.map(c => c.data.transition)).toEqual([1, undefined]);
    });
});

describe('Brightness preview', () => {
    it('should preview brightness without calling a service and keep it over a hass update', () => {
        const { hass, callService } = createHass({ 'light.preview_single': { state: 'on', brightness: 255 } });
        const light = new LightController('light.preview_single');
        light.hass = hass;
        const onChange = jest.fn();
        light.registerOnPropertyChanged('test', onChange);

        light.previewBrightnessValue(40);

        expect(light.brightnessValue).toBe(40);
        expect(callService).not.toHaveBeenCalled();
        expect(onChange).toHaveBeenCalledTimes(1);

        light.hass = createHass({ 'light.preview_single': { state: 'on', brightness: 128 } }).hass;
        expect(light.brightnessValue).toBe(40);

        light.releaseBrightnessPreview();
        expect(light.brightnessValue).toBe(50);
        expect(onChange).toHaveBeenCalledTimes(2);
    });

    it('should show the light as on while previewing an off light', () => {
        const { hass } = createHass({ 'light.preview_off': { state: 'off' } });
        const light = new LightController('light.preview_off');
        light.hass = hass;

        light.previewBrightnessValue(30);
        expect(light.isOn()).toBe(true);

        light.releaseBrightnessPreview();
        expect(light.isOn()).toBe(false);
    });

    it('should drop the preview when the light is turned off', () => {
        const { hass } = createHass({ 'light.preview_toggle': { state: 'on', brightness: 255 } });
        const light = new LightController('light.preview_toggle');
        light.hass = hass;

        light.previewBrightnessValue(40);
        light.turnOff();

        expect(light.isOn()).toBe(false);
        expect(light.brightnessValue).toBe(0);
    });

    it('should compute all preview steps of an area from the brightness at the start', () => {
        const { hass } = createHass({
            'light.preview_area_a': { state: 'on', brightness: 204 }, // 80 %
            'light.preview_area_b': { state: 'on', brightness: 77 } // 30 %
        });
        const area = new AreaLightController(hass, ['light.preview_area_a', 'light.preview_area_b'], new Color(255, 255, 255));
        area.hass = hass;
        const [a, b] = area.getLights();

        // small steps would get stuck on rounding (80 % light would not move at all) without the start baseline
        for (let v = 56; v <= 70; v++) {
            area.previewBrightnessValue(v);
        }

        expect(a.brightnessValue).toBe(87);
        expect(b.brightnessValue).toBe(53);
    });

    it('should send the previewed values of an area', () => {
        const { hass, calls } = createHass({
            'light.preview_send_a': { state: 'on', brightness: 204 },
            'light.preview_send_b': { state: 'on', brightness: 77 }
        });
        const area = new AreaLightController(hass, ['light.preview_send_a', 'light.preview_send_b'], new Color(255, 255, 255));
        area.hass = hass;

        area.previewBrightnessValue(60);
        area.previewBrightnessValue(70);
        area.setBrightnessValue(70);

        expect(calls.map(c => c.data.brightness)).toEqual([Math.round(0.87 * 255), Math.round(0.53 * 255)]);

        area.releaseBrightnessPreview();
        area.previewBrightnessValue(70); // new baseline from the current state
        expect(area.getLights().map(l => l.brightnessValue)).toEqual([87, 53]);
    });

    it('should preview the value on all lights of an area when all are off', () => {
        const { hass } = createHass({
            'light.preview_all_off_a': { state: 'off' },
            'light.preview_all_off_b': { state: 'off' }
        });
        const area = new AreaLightController(hass, ['light.preview_all_off_a', 'light.preview_all_off_b'], new Color(255, 255, 255));
        area.hass = hass;

        area.previewBrightnessValue(30);

        expect(area.getLights().map(l => l.brightnessValue)).toEqual([30, 30]);
    });

    it('should preview only the single lit light of an area', () => {
        const { hass } = createHass({
            'light.preview_one_lit_a': { state: 'on', brightness: 255 },
            'light.preview_one_lit_b': { state: 'off' }
        });
        const area = new AreaLightController(hass, ['light.preview_one_lit_a', 'light.preview_one_lit_b'], new Color(255, 255, 255));
        area.hass = hass;
        const [a, b] = area.getLights();

        area.previewBrightnessValue(30);

        expect(a.brightnessValue).toBe(30);
        expect(b.isOn()).toBe(false);
    });

    it('should drop the preview when the light is turned on', () => {
        const { hass } = createHass({ 'light.preview_turn_on': { state: 'off' } });
        const light = new LightController('light.preview_turn_on');
        light.hass = hass;

        light.previewBrightnessValue(0);
        light.turnOn();

        expect(light.isOn()).toBe(true);
    });

    it('should ignore brightness preview on a switch and on an unavailable light', () => {
        const { hass } = createHass({ 'switch.preview_switch': { state: 'on' } });
        const sw = new LightController('switch.preview_switch');
        sw.hass = hass;
        const unavailableHass = createHass({ 'light.preview_unavailable': { state: 'off' } }).hass;
        (unavailableHass.states['light.preview_unavailable'] as unknown as { state: string }).state = 'unavailable';
        const unavailable = new LightController('light.preview_unavailable');
        unavailable.hass = unavailableHass;
        const onChange = jest.fn();
        sw.registerOnPropertyChanged('test', onChange);
        unavailable.registerOnPropertyChanged('test', onChange);

        sw.previewBrightnessValue(30);
        unavailable.previewBrightnessValue(30);

        expect(unavailable.isOn()).toBe(false);
        expect(onChange).not.toHaveBeenCalled();
    });

    it('should report the light as off while previewing 0 and clamp the value', () => {
        const { hass } = createHass({ 'light.preview_clamp': { state: 'on', brightness: 255 } });
        const light = new LightController('light.preview_clamp');
        light.hass = hass;

        light.previewBrightnessValue(-5);
        expect(light.brightnessValue).toBe(0);
        expect(light.isOff()).toBe(true);

        light.previewBrightnessValue(150);
        expect(light.brightnessValue).toBe(100);
    });

    it('should drop the preview of all lights when an area is turned off', () => {
        const { hass } = createHass({
            'light.preview_area_off_a': { state: 'on', brightness: 255 },
            'light.preview_area_off_b': { state: 'on', brightness: 128 }
        });
        const area = new AreaLightController(hass, ['light.preview_area_off_a', 'light.preview_area_off_b'], new Color(255, 255, 255));
        area.hass = hass;

        area.previewBrightnessValue(30);
        area.turnOff();

        expect(area.isOff()).toBe(true);
        expect(area.getLights().map(l => l.brightnessValue)).toEqual([0, 0]);
    });

    it('should not notify on release when nothing is previewed', () => {
        const { hass } = createHass({ 'light.preview_no_release': { state: 'on', brightness: 255 } });
        const light = new LightController('light.preview_no_release');
        light.hass = hass;
        const onChange = jest.fn();
        light.registerOnPropertyChanged('test', onChange);

        light.releaseBrightnessPreview();

        expect(onChange).not.toHaveBeenCalled();
    });
});
