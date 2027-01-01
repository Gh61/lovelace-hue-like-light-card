import { HomeAssistant } from '../src/ha/types';
import { ActionHandler } from '../src/core/action-handler';
import { HueDialogLightTile } from '../src/controls/dialog-light-tile';
import { HueDialogSceneHATile } from '../src/controls/dialog-scene-ha-tile';
import { HueDialogTile } from '../src/controls/dialog-tile';
import { noop } from '../src/types/functions';
import { SceneConfig } from '../src/types/types-config';
import { ISingleLightContainer } from '../src/types/types-interface';
import './mockup-ha-elements';

/**
 * The tiles get their gestures through the `action` event of the element bound in their template.
 */
describe('HueDialogTile actions', () => {
    const lightId = 'light.test';
    const sceneId = 'scene.test';

    const createLightTile = (entityId: string | undefined = lightId) => {
        const tile = document.createElement(HueDialogLightTile.ElementName) as HueDialogLightTile;
        tile.lightContainer = {
            isOn: () => false,
            isOff: () => true,
            isUnavailable: () => false,
            getTitle: () => ({ resolveToString: () => 'Test light' }),
            getIcon: () => 'mdi:lightbulb',
            getEntityId: () => entityId,
            registerOnPropertyChanged: noop,
            unregisterOnPropertyChanged: noop
        } as unknown as ISingleLightContainer;
        return tile;
    };

    const createSceneTile = (icon?: string) => {
        const tile = document.createElement(HueDialogSceneHATile.ElementName) as HueDialogSceneHATile;
        tile.cardTitle = 'Card';
        tile.hass = {
            states: { [sceneId]: { entity_id: sceneId, attributes: { friendly_name: 'Card Test scene' } } }
        } as unknown as HomeAssistant;
        tile.sceneConfig = Object.assign(new SceneConfig(sceneId), { icon });
        return tile;
    };

    const attach = async <T extends HueDialogTile>(tile: T, selector: string) => {
        const showMoreInfo = jest.fn();
        tile.actionHandler = { showMoreInfo } as unknown as ActionHandler;
        document.body.appendChild(tile);
        await tile.updateComplete;

        const target = tile.renderRoot.querySelector(selector)!;
        const fire = (action: string) => target.dispatchEvent(new CustomEvent('action', { detail: { action } }));
        return { tile, showMoreInfo, fire };
    };

    afterEach(() => {
        document.body.innerHTML = '';
    });

    describe('light tile', () => {
        const tapArea = '.tap-area';

        it('should select the light on tap', async () => {
            const { tile, showMoreInfo, fire } = await attach(createLightTile(), tapArea);
            const selected = jest.fn();
            tile.addEventListener('selected-change', selected);

            fire('tap');

            expect(tile.isSelected).toBe(true);
            expect(selected).toHaveBeenCalledTimes(1);
            expect(selected.mock.calls[0][0].detail.tileElement).toBe(tile);
            expect(showMoreInfo).not.toHaveBeenCalled();
        });

        it('should open more-info of the light on hold', async () => {
            const { tile, showMoreInfo, fire } = await attach(createLightTile(), tapArea);

            fire('hold');

            expect(showMoreInfo).toHaveBeenCalledTimes(1);
            expect(showMoreInfo).toHaveBeenCalledWith(lightId);
            expect(tile.isSelected).toBe(false);
        });

        it('should do nothing on hold when the tile has no entity', async () => {
            const { tile, showMoreInfo, fire } = await attach(createLightTile(''), tapArea);
            tile.actionHandler = undefined as unknown as ActionHandler;

            expect(() => fire('hold')).not.toThrow();
            expect(showMoreInfo).not.toHaveBeenCalled();
        });

        it('should throw on hold when the ActionHandler is not set', async () => {
            const { tile } = await attach(createLightTile(), tapArea);
            tile.actionHandler = undefined as unknown as ActionHandler;

            expect(() => tile['handleAction'](new CustomEvent('action', { detail: { action: 'hold' } }) as never))
                .toThrow('ActionHandler not set');
        });
    });

    describe('scene tile', () => {
        const tileArea = '.hue-tile.scene';

        it('should activate the scene on tap', async () => {
            const { tile, showMoreInfo, fire } = await attach(createSceneTile(), tileArea);
            const activateTile = jest.fn();
            Object.assign(tile, { activateTile });
            const activated = jest.fn();
            tile.addEventListener('activated', activated);

            fire('tap');

            expect(activateTile).toHaveBeenCalledTimes(1);
            expect(activated).toHaveBeenCalledTimes(1);
            expect(showMoreInfo).not.toHaveBeenCalled();
        });

        it.each([
            [undefined, 'mdi:palette'],
            ['mdi:sofa', 'mdi:sofa'],
            ['', undefined]
        ])('should show the icon %p as %p', async (icon, expected) => {
            const { tile } = await attach(createSceneTile(icon), tileArea);
            expect(tile.renderRoot.querySelector('ha-icon')?.getAttribute('icon')).toBe(expected);
        });

        it('should open more-info of the scene on hold', async () => {
            const { showMoreInfo, fire } = await attach(createSceneTile(), tileArea);

            fire('hold');

            expect(showMoreInfo).toHaveBeenCalledTimes(1);
            expect(showMoreInfo).toHaveBeenCalledWith(sceneId);
        });
    });
});
