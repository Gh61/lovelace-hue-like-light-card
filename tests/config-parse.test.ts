import { ColorExtended } from '../src/core/colors/color-extended';
import { HueLikeLightCardConfig } from '../src/types/config';
import { Consts } from '../src/types/consts';
import { HueLikeLightCardConfigInterface, KnownIconSize, SceneProvider } from '../src/types/types-config';

describe('Config parse', () => {
    it('parse default config', () => {
        const c = {
            entity: 'light.test'
        };

        const config = new HueLikeLightCardConfig(c);

        expect(config.entity).toBe('light.test');
        expect(config.getEntities().getIdList()).toStrictEqual(['light.test']);

        expect(config.iconSize).toBe(Consts.IconSize[KnownIconSize.Original]);
        expect(config.sceneProvider).toStrictEqual([SceneProvider.HaScenes]);
    });

    it('should accept only lights and switches', () => {
        const error = 'Unsupported entity type: sensor';

        expect(() => new HueLikeLightCardConfig({ entity: 'sensor.test' })).toThrow(error);
        expect(() => new HueLikeLightCardConfig({ entities: ['light.test', 'sensor.test'] })).toThrow(error);
        expect(() => new HueLikeLightCardConfig({ entities: [{ entity: 'sensor.test' }] })).toThrow(error);
        expect(() => new HueLikeLightCardConfig({ entity: 'light.test', groupEntity: 'sensor.test' })).toThrow(error);
        expect(() => new HueLikeLightCardConfig({ entities: ['light.test', 'switch.test'], groupEntity: 'light.group' })).not.toThrow();
    });

    it('parse sceneProvider', () => {
        const config = new HueLikeLightCardConfig({
            entity: 'light.test',
            sceneProvider: [SceneProvider.ScenePresets, SceneProvider.HaScenes]
        });

        expect(config.sceneProvider).toStrictEqual([SceneProvider.ScenePresets, SceneProvider.HaScenes]);
    });

    it('parse unset sceneProvider', () => {
        const config = new HueLikeLightCardConfig({
            entity: 'light.test'
        });

        expect(config.sceneProvider).toStrictEqual([SceneProvider.HaScenes]);
    });

    it('parse set empty sceneProvider', () => {
        const config = new HueLikeLightCardConfig({
            entity: 'light.test',
            sceneProvider: []
        });

        expect(config.sceneProvider).toStrictEqual([]);
    });

    // Rows of tiles
    it('parse unset sceneRows and lightRows', () => {
        const config = new HueLikeLightCardConfig({ entity: 'light.test' });

        expect(config.sceneRows).toBe(2);
        expect(config.lightRows).toBe(1);
    });

    it('parse sceneRows and lightRows', () => {
        const config = new HueLikeLightCardConfig({ entity: 'light.test', sceneRows: 1, lightRows: 3 });

        expect(config.sceneRows).toBe(1);
        expect(config.lightRows).toBe(3);
    });

    it.each([0, 4, -1, 1.5, '2'])('should not accept %p as sceneRows and lightRows', value => {
        const rows = value as number;

        expect(() => new HueLikeLightCardConfig({ entity: 'light.test', sceneRows: rows })).toThrow(`sceneRows '${value}' is not valid`);
        expect(() => new HueLikeLightCardConfig({ entity: 'light.test', lightRows: rows })).toThrow(`lightRows '${value}' is not valid`);
    });

    // Colors
    it('parse unset offColor and hueScreenBgColor as Hue App colors', () => {
        const config = new HueLikeLightCardConfig({
            entity: 'light.test'
        });

        expect(config.offColor).toBe(Consts.OffColor);
        expect(config.getDialogOffColor().toString()).toBe(new ColorExtended(Consts.DialogOffColor).toString());
        expect(config.hueScreenBgColor).toBe(Consts.DialogBgColor);
    });

    it('parse unset offColor and hueScreenBgColor as theme colors when the hueStyle colors are off', () => {
        const config = new HueLikeLightCardConfig({
            entity: 'light.test',
            hueStyle: { colors: false }
        });

        expect(config.getOffColor().isThemeColor()).toBe(true);
        expect(config.getDialogOffColor().isThemeColor()).toBe(true);
        expect(config.getHueScreenBgColor().isThemeColor()).toBe(true);
    });

    it('parse unset Hue screen colors by the hueScreenStyle colors, the card colors by hueStyle', () => {
        const themeScreen = new HueLikeLightCardConfig({
            entity: 'light.test',
            hueScreenStyle: { colors: false }
        });

        expect(themeScreen.offColor).toBe(Consts.OffColor);
        expect(themeScreen.getDialogOffColor().isThemeColor()).toBe(true);
        expect(themeScreen.getHueScreenBgColor().isThemeColor()).toBe(true);

        const hueScreen = new HueLikeLightCardConfig({
            entity: 'light.test',
            hueStyle: false,
            hueScreenStyle: ['colors']
        });

        expect(hueScreen.getOffColor().isThemeColor()).toBe(true);
        expect(hueScreen.getDialogOffColor().toString()).toBe(new ColorExtended(Consts.DialogOffColor).toString());
        expect(hueScreen.hueScreenBgColor).toBe(Consts.DialogBgColor);
    });

    it('parse offColor and hueScreenBgColor', () => {
        const config = new HueLikeLightCardConfig({
            entity: 'light.test',
            hueStyle: false,
            offColor: '#123456',
            hueScreenBgColor: '#171717'
        });

        expect(config.offColor).toBe('#123456');
        expect(config.getDialogOffColor().isThemeColor()).toBe(false);
        expect(config.getHueScreenBgColor().isThemeColor()).toBe(false);
    });

    // IconSize
    it('parse icon size enum', () => {
        const c = {
            entity: 'light.test',
            iconSize: 'Big'
        };

        const config = new HueLikeLightCardConfig(c);

        expect(config.iconSize).toBe(Consts.IconSize[KnownIconSize.Big]);
    });

    it('parse icon size number', () => {
        const c = {
            entity: 'light.test',
            iconSize: 1.7569
        };

        const config = new HueLikeLightCardConfig(c);

        expect(config.iconSize).toBe(1.7569);
    });

    it('parse icon size error', () => {
        const c = {
            entity: 'light.test',
            iconSize: 'bigger'
        };

        expect(() => {
            new HueLikeLightCardConfig(c);
        }).toThrow();
    });

    it('parse icon size bool error', () => {
        const c = {
            entity: 'light.test',
            iconSize: true
        };
        const cTyped = (c as unknown) as HueLikeLightCardConfigInterface;

        expect(() => {
            new HueLikeLightCardConfig(cTyped);
        }).toThrow();
    });

    // Groups
    it('parse expandGroups', () => {
        const scenes: string[] = [];

        const unset = new HueLikeLightCardConfig({ entity: 'light.test', scenes });
        expect(unset.expandGroups).toBe(false);
        expect(unset.isInitialized).toBe(true);

        // hass is needed to know the lights of the groups
        const set = new HueLikeLightCardConfig({ entity: 'light.test', scenes, expandGroups: true });
        expect(set.expandGroups).toBe(true);
        expect(set.isInitialized).toBe(false);
    });

    // InfoEntity
    it('parse infoEntity', () => {
        expect(new HueLikeLightCardConfig({ entity: 'light.test' }).infoEntity).toBeUndefined();
        expect(new HueLikeLightCardConfig({ entity: 'light.test', infoEntity: 'sensor.power' }).infoEntity).toBe('sensor.power');
    });

    // LiveUpdate
    it('parse default liveUpdate', () => {
        const config = new HueLikeLightCardConfig({
            entity: 'light.test'
        });

        expect(config.liveUpdate).toBe(true);
    });

    it('parse liveUpdate false', () => {
        const config = new HueLikeLightCardConfig({
            entity: 'light.test',
            liveUpdate: false
        });

        expect(config.liveUpdate).toBe(false);
    });
});
