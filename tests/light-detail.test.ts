import { HueColorTempPicker } from '../src/controls/color-temp-picker';
import { HueLightDetail, LightMarkerManager } from '../src/controls/light-detail';
import { AreaLightController } from '../src/core/area-light-controller';
import { Action, noop } from '../src/types/functions';
import { ISingleLightContainer } from '../src/types/types-interface';
import './mockup-ha-elements';

describe('HueLightDetail', () => {
    const createDetail = () => {
        let lightChanged: Action = () => undefined;
        const light = {
            getLights: () => [light],
            registerOnPropertyChanged: (_: string, callback: Action) => lightChanged = callback
        };
        const detail = new HueLightDetail();
        detail.areaController = { getLights: () => [light] } as unknown as AreaLightController;
        detail['registerLightsPropertyChanged'](detail.areaController);
        return { detail, light, changeLight: () => lightChanged() };
    };

    it('should ignore a change of a light before the first render', () => {
        const { changeLight } = createDetail();

        // an error would go to the hass setter of all cards with the light
        expect(changeLight).not.toThrow();
    });

    it('should apply a change of a light to its marker', () => {
        const { detail, light, changeLight } = createDetail();
        const applyState = jest.fn();
        detail['_lightMarkerManager'] = { applyState } as never;

        changeLight();

        expect(applyState).toHaveBeenCalledWith(light, true);
    });

    it('should stay shown when it was hidden twice before', () => {
        jest.useFakeTimers();
        const { detail } = createDetail();
        detail['updateColorPickerSize'] = noop; // nothing is rendered
        detail.show();
        jest.advanceTimersByTime(300);

        detail.hide();
        detail.hide();
        detail.show();
        jest.advanceTimersByTime(1000);
        expect(detail.style.display).toBe('');

        detail.hide();
        jest.advanceTimersByTime(300);
        expect(detail.style.display).toBe('none');
        jest.useRealTimers();
    });

    it('should group the lights after a selection, when the temp range is set', () => {
        const calls: string[] = [];
        const { detail } = createDetail();
        const features = { isEmpty: () => false, isOnlyBrightness: () => false, colorTemp: true, colorTempMinKelvin: 2000, colorTempMaxKelvin: 6500 };
        detail['_modeSelector'] = { selectPossibleMode: () => undefined } as never;
        detail['_colorPicker'] = { setTempRange: () => calls.push('range') } as never;
        detail['_lightMarkerManager'] = { regroup: () => calls.push('regroup') } as never;
        detail['toggleFullSizedBrightness'] = () => undefined;
        detail['onLightContainerState'] = () => calls.push('activate');
        detail.lightContainer = { features } as never;

        detail['onLightContainerChanged']();

        expect(calls).toStrictEqual(['range', 'activate', 'regroup']);
    });
});

describe('LightMarkerManager', () => {
    const createLight = (id: string, colorTemp: number, isOn = true) => {
        const light = {
            colorTemp,
            isLit: isOn,
            features: { color: true, colorTemp: true, isEmpty: () => false, isOnlyBrightness: () => false },
            getEntityId: () => id,
            getIcon: () => 'mdi:lamp',
            isOn: () => light.isLit,
            isUnavailable: () => false,
            isColorModeColor: () => false,
            isColorModeTemp: () => light.isLit
        };
        return light;
    };
    const create = (...lights: ReturnType<typeof createLight>[]) => {
        const picker = new HueColorTempPicker();
        const onActivation = jest.fn();
        const manager = new LightMarkerManager(picker, false, onActivation);
        manager.add(...lights as unknown as ISingleLightContainer[]);

        const getMarker = (light: unknown) => manager.getMarker(light as ISingleLightContainer);
        return {
            onActivation,
            picker,
            getMarker,
            select: (light: unknown) => {
                getMarker(light).setActive(false);
                manager.regroup();
            },
            change: (light: unknown) => manager.applyState(light as ISingleLightContainer, true),
            /** @returns sorted entity ids of every group, the active one is the last. */
            getGroups: () => picker['_markers'].map(m => ('markers' in m ? m.markers as typeof m[] : [m]).map(x => x.name).sort())
        };
    };

    it('should merge the other lights again after selecting a light', () => {
        const lights = ['a', 'b', 'c', 'd'].map(id => createLight(id, 2700));
        const { select, getGroups, onActivation } = create(...lights);

        select(lights[0]);
        expect(getGroups()).toStrictEqual([['b', 'c', 'd'], ['a']]);

        select(lights[1]);
        expect(getGroups()).toStrictEqual([['a', 'c', 'd'], ['b']]);
        expect(onActivation).toHaveBeenLastCalledWith([lights[1]]);
    });

    it('should not merge different temperatures out of the range of the selected light', () => {
        const lights = [createLight('a', 3000), createLight('b', 4000), createLight('c', 6500)];
        const { picker, select, getMarker, getGroups } = create(...lights);
        picker.setTempRange(2202, 4000);

        select(lights[0]);

        expect(getGroups()).toStrictEqual([['b'], ['c'], ['a']]);
        expect(getMarker(lights[2]).temp).toBe(6500);
    });

    it('should show the real value of a light that left a group', () => {
        const lights = [createLight('a', 2700), createLight('b', 2750), createLight('c', 5000)];
        const { select, getMarker, getGroups } = create(...lights);
        select(lights[2]);
        expect(getGroups()).toStrictEqual([['a', 'b'], ['c']]);

        select(lights[0]);

        expect(getGroups()).toStrictEqual([['b'], ['c'], ['a']]);
        expect(lights.map(l => getMarker(l).temp)).toStrictEqual([2700, 2750, 5000]);
    });

    it('should merge a light only when it is on', () => {
        const lights = [createLight('a', 2700), createLight('b', 2700, false), createLight('c', 5000)];
        const { select, change, getGroups } = create(...lights);
        select(lights[2]);
        expect(getGroups()).toStrictEqual([['a'], ['b'], ['c']]);

        lights[1].isLit = true;
        change(lights[1]);

        expect(getGroups()).toStrictEqual([['a', 'b'], ['c']]);
    });

    it('should not change the selection when another light gets the same value', () => {
        const lights = [createLight('a', 2700), createLight('b', 5000)];
        const { select, change, getGroups, onActivation } = create(...lights);
        select(lights[0]);
        onActivation.mockClear();

        lights[1].colorTemp = 2700;
        change(lights[1]);

        expect(getGroups()).toStrictEqual([['b'], ['a']]);
        expect(onActivation).not.toHaveBeenCalled();
    });
});
