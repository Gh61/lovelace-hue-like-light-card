import { HueLightDetail } from '../src/controls/light-detail';
import { AreaLightController } from '../src/core/area-light-controller';
import { Action } from '../src/types/functions';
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
});
