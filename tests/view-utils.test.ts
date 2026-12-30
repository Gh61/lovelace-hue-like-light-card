import { render } from 'lit';
import { HomeAssistant } from '../src/ha/types';
import { AreaLightController } from '../src/core/area-light-controller';
import { Color } from '../src/core/colors/color';
import { LiveUpdateSession } from '../src/core/live-update-session';
import { ViewUtils } from '../src/core/view-utils';
import { Consts } from '../src/types/consts';
import { Action1, noop } from '../src/types/functions';

describe('ViewUtils.getHueVar', () => {
    it('should prefer the public variable over the default one', () => {
        expect(ViewUtils.getHueVar('background')).toBe('var(--hue-background, var(--hue-default-background))');
        expect(ViewUtils.getHueVar('tile-off-color', 'red')).toBe('var(--hue-tile-off-color, var(--hue-default-tile-off-color, red))');
    });
});

describe('ViewUtils.getDefaultVar', () => {
    it('should use only the default variable', () => {
        expect(ViewUtils.getDefaultVar('light-box-shadow')).toBe('var(--hue-default-light-box-shadow)');
        expect(ViewUtils.getDefaultVar('light-background', 'red')).toBe('var(--hue-default-light-background, red)');
    });
});

describe('ViewUtils.calculateDefaultShadow', () => {
    const createCtrl = (isOn: boolean) => ({ isOn: () => isOn, isOff: () => !isOn, brightnessValue: 50 }) as unknown as AreaLightController;

    it('should depend on the height of the element only while the lights are on', () => {
        expect(ViewUtils.calculateDefaultShadow(100, createCtrl(true), true)).toBe('inset 0px -67.5px 50px -20px rgba(0,0,0,0.65)');
        expect(ViewUtils.calculateDefaultShadow(0, createCtrl(true), true)).toBe(''); // not displayed
        expect(ViewUtils.calculateDefaultShadow(0, createCtrl(false), true)).toBe(ViewUtils.calculateDefaultShadow(100, createCtrl(false), true));
    });
});

describe('ViewUtils.addThemeShadow', () => {
    const shadow = 'inset 0px 0px 10px rgba(0,0,0,0.2)';
    const originalCss = globalThis.CSS;

    // jsdom has no CSS.supports - `none` and `0` are valid values on their own, but not in a list
    beforeEach(() => {
        globalThis.CSS = { supports: (property: string, value: string) => property === 'box-shadow' && !/, (none|0)$/.test(value) } as unknown as typeof CSS;
    });

    afterEach(() => {
        globalThis.CSS = originalCss;
    });

    it('should add the theme shadow under the card shadow', () => {
        expect(ViewUtils.addThemeShadow(shadow, '0 2px 4px red')).toBe(`${shadow}, 0 2px 4px red`);
    });

    it('should keep only the card shadow when the theme has none', () => {
        expect(ViewUtils.addThemeShadow(shadow, '')).toBe(shadow);
        expect(ViewUtils.addThemeShadow(shadow, 'none')).toBe(shadow);
        expect(ViewUtils.addThemeShadow(shadow, '0')).toBe(shadow);
    });

    it('should return an empty shadow until the card shadow is known', () => {
        expect(ViewUtils.addThemeShadow('', '0 2px 4px red')).toBe('');
    });
});

describe('ViewUtils.createInfoEntity', () => {
    const renderInfo = (entityId: string | undefined, state = '35', onClick: Action1<string> = noop) => {
        const hass = {
            states: { 'sensor.power': { state, attributes: { friendly_name: 'Power' } } },
            formatEntityState: (entity: { state: string }) => `${entity.state} W`
        } as unknown as HomeAssistant;
        const container = document.createElement('div');
        render(ViewUtils.createInfoEntity(hass, entityId, onClick), container);
        return container.querySelector<HTMLElement>('.info-entity');
    };

    it('should show the state formatted by Home Assistant', () => {
        const info = renderInfo('sensor.power');
        expect(info?.textContent).toBe('35 W');
        expect(info?.title).toBe('Power');
    });

    it('should call the action on click', () => {
        const onClick = jest.fn();
        renderInfo('sensor.power', '35', onClick)?.click();
        expect(onClick).toHaveBeenCalledWith('sensor.power');
    });

    it('should show nothing without an entity or its value', () => {
        expect(renderInfo(undefined)).toBeNull();
        expect(renderInfo('sensor.power', 'unavailable')).toBeNull();
        expect(renderInfo('sensor.power', 'unknown')).toBeNull();
    });

    it('should show a wrong entity', () => {
        expect(renderInfo('sensor.wrong')?.textContent).toBe('MISS[sensor.wrong]');
    });
});

describe('ViewUtils brightness slider', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const createSlider = (name: string, state: 'on' | 'off') => {
        const ids = [`light.${name}_a`, `light.${name}_b`];
        const states = Object.fromEntries(ids.map(id => [id, { entity_id: id, state, attributes: { brightness: 255 } }]));
        const callService = jest.fn((..._args: unknown[]) => Promise.resolve());
        const hass = { states, callService } as unknown as HomeAssistant;
        const area = new AreaLightController(hass, ids, new Color(1, 2, 3));
        area.hass = hass;

        const session = new LiveUpdateSession<number>(true, () => area.releaseBrightnessPreview());
        const createEvent = (value: number) => new CustomEvent('change', { detail: { value } });
        return {
            area,
            slide: (value: number) => ViewUtils['sliderSliding'](createEvent(value), area, session),
            release: (value: number) => ViewUtils['sliderChanged'](createEvent(value), area, noop, session),
            getBrightnessCalls: () => callService.mock.calls.map(c => c[2] as { brightness?: number }).filter(d => d.brightness != null)
        };
    };

    it('should drop the waiting value when the lights are turned off meanwhile', async () => {
        const { area, slide, release, getBrightnessCalls } = createSlider('slider_off', 'on');

        slide(50);
        await jest.advanceTimersByTimeAsync(Consts.LiveUpdateMinInterval / 2); // sent
        release(30); // waits for the minimal interval
        area.turnOff();
        await jest.advanceTimersByTimeAsync(Consts.LiveUpdateHoldTime * 2);

        expect(getBrightnessCalls()).toHaveLength(2); // 50 % for both lights
        expect(area.isOn()).toBe(false);
    });

    it('should drop the first sliding value when the lights are turned off before it is sent', async () => {
        const { area, slide, getBrightnessCalls } = createSlider('slider_first', 'on');

        slide(50);
        area.turnOff();
        await jest.advanceTimersByTimeAsync(Consts.LiveUpdateHoldTime * 2);

        expect(getBrightnessCalls()).toEqual([]);
        expect(area.isOn()).toBe(false);
    });

    it('should drop the waiting value when a scene is activated meanwhile', async () => {
        const { area, slide, release, getBrightnessCalls } = createSlider('slider_scene', 'on');

        slide(50);
        await jest.advanceTimersByTimeAsync(Consts.LiveUpdateMinInterval / 2); // sent
        release(30); // waits for the minimal interval
        area.turnOff();
        area.turnOn('scene.test');
        await jest.advanceTimersByTimeAsync(Consts.AssumedStateTimeout * 2);

        expect(getBrightnessCalls()).toHaveLength(2); // 50 % for both lights
        expect(area.isOn()).toBe(false);
    });

    it('should turn on all lights when they were off', async () => {
        const { release, getBrightnessCalls } = createSlider('slider_on', 'off');

        release(30);
        await jest.advanceTimersByTimeAsync(Consts.LiveUpdateHoldTime * 2);

        expect(getBrightnessCalls().map(d => d.brightness)).toEqual([77, 77]);
    });

    it('should turn on all lights when sliding up from off', async () => {
        const { slide, release, getBrightnessCalls } = createSlider('slider_up', 'off');

        slide(10);
        slide(20);
        release(30);
        await jest.advanceTimersByTimeAsync(Consts.LiveUpdateHoldTime * 2);

        expect(getBrightnessCalls().slice(-2).map(d => d.brightness)).toEqual([77, 77]);
    });

    it('should send zero', async () => {
        const { release, getBrightnessCalls } = createSlider('slider_zero', 'on');

        release(0);
        await jest.advanceTimersByTimeAsync(Consts.LiveUpdateHoldTime * 2);

        expect(getBrightnessCalls().map(d => d.brightness)).toEqual([0, 0]);
    });
});
