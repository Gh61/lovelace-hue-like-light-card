import { HomeAssistant } from '../src/ha/types';
import { AreaLightController } from '../src/core/area-light-controller';
import { Color } from '../src/core/colors/color';
import { IconHelper } from '../src/core/icon-helper';
import { LightController } from '../src/core/light-controller';
import { HassLightEntity } from '../src/types/types-hass';

const icons: Record<string, unknown> = {
    'entity.wled': { light: { main: { default: 'mdi:led-strip-variant' } }, switch: { sync: { default: 'mdi:sync-off', state: { on: 'mdi:sync' } } } },
    'entity.hue': { light: { ['hue_light']: { ['state_attributes']: {} }, ['hue_grouped_light']: { default: 'mdi:lightbulb-group' } } },
    'entity_component.switch': {
        _: { default: 'mdi:toggle-switch-variant', state: { off: 'mdi:toggle-switch-variant-off' } },
        outlet: { default: 'mdi:power-plug', state: { off: 'mdi:power-plug-off' } }
    }
};

interface TestEntity {
    platform?: string;
    translationKey?: string;
    attributes?: Record<string, unknown>;
}

function createHass(entityId: string, entity: TestEntity, loadError?: Error) {
    const sendMessagePromise = jest.fn(async (msg: { category: string, integration: string }) => {
        if (loadError)
            throw loadError;

        return { resources: { [msg.integration]: icons[`${msg.category}.${msg.integration}`] } };
    });
    const hass = {
        states: { [entityId]: { ['entity_id']: entityId, state: 'off', attributes: entity.attributes ?? {} } },
        entities: { [entityId]: { platform: entity.platform, ['translation_key']: entity.translationKey } },
        connection: { sendMessagePromise }
    } as unknown as HomeAssistant;
    return { hass, sendMessagePromise };
}

function getEntityIcon(entityId: string, entity: TestEntity) {
    const { hass } = createHass(entityId, entity);
    return IconHelper.getEntityIcon(entityId, hass.states[entityId] as HassLightEntity, hass);
}

const flush = () => new Promise(resolve => setTimeout(resolve));

describe('IconHelper.getEntityIcon', () => {
    it('should return the icon of the domain and device class for a switch', async () => {
        expect(await getEntityIcon('switch.a', {})).toBe('mdi:toggle-switch-variant');
        expect(await getEntityIcon('switch.a', { attributes: { ['device_class']: 'outlet' } })).toBe('mdi:power-plug');
        expect(await getEntityIcon('switch.a', { attributes: { ['device_class']: 'unknown' } })).toBe('mdi:toggle-switch-variant');
    });

    it('should prefer the icon of the integration, in the variant for the state on', async () => {
        expect(await getEntityIcon('switch.a', { platform: 'wled', translationKey: 'sync' })).toBe('mdi:sync');
        expect(await getEntityIcon('light.a', { platform: 'wled', translationKey: 'main' })).toBe('mdi:led-strip-variant');
    });

    it('should return the icon of the domain for a switch without an icon of its integration', async () => {
        expect(await getEntityIcon('switch.a', { platform: 'wled', translationKey: 'other' })).toBe('mdi:toggle-switch-variant');
    });

    it('should return null for a light without an icon of its integration', async () => {
        expect(await getEntityIcon('light.a', {})).toBeNull();
        expect(await getEntityIcon('light.a', { platform: 'hue', translationKey: 'hue_light' })).toBeNull();
        expect(await getEntityIcon('light.a', { platform: 'wled', translationKey: 'other' })).toBeNull();
    });

    it('should return null for a light when the icon of its integration is only another bulb', async () => {
        expect(await getEntityIcon('light.a', { platform: 'hue', translationKey: 'hue_grouped_light' })).toBeNull();
    });

    it('should load the icons of an integration only once', async () => {
        const { hass, sendMessagePromise } = createHass('light.a', { platform: 'once', translationKey: 'x' });
        const entity = hass.states['light.a'] as HassLightEntity;

        await Promise.all([IconHelper.getEntityIcon('light.a', entity, hass), IconHelper.getEntityIcon('light.a', entity, hass)]);

        expect(sendMessagePromise).toHaveBeenCalledTimes(1);
    });

    it('should return null when the icons can not be loaded', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation();
        const { hass } = createHass('light.a', { platform: 'failing', translationKey: 'x' }, new Error('unknown command'));

        expect(await IconHelper.getEntityIcon('light.a', hass.states['light.a'] as HassLightEntity, hass)).toBeNull();
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});

describe('LightController.getIcon', () => {
    it('should notify about the loaded icon', async () => {
        const light = new LightController('switch.a');
        const callback = jest.fn();
        light.registerOnPropertyChanged('test', callback);

        light.hass = createHass('switch.a', {}).hass;
        expect(light.getIcon()).toBeNull();

        await flush();
        expect(light.getIcon()).toBe('mdi:toggle-switch-variant');
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(['getIcon'], light);
    });

    it('should prefer the own icon of the entity', async () => {
        const light = new LightController('switch.a');
        light.hass = createHass('switch.a', { attributes: { icon: 'mdi:lamp' } }).hass;

        await flush();
        expect(light.getIcon()).toBe('mdi:lamp');
    });

    it('should look for the icon again only when the entity registry changes', async () => {
        const getIcon = jest.spyOn(IconHelper, 'getEntityIcon');
        const light = new LightController('switch.a');
        const { hass } = createHass('switch.a', {});

        light.hass = hass;
        light.hass = { ...hass, states: { 'switch.a': { ...hass.states['switch.a'], state: 'on' } } };
        expect(getIcon).toHaveBeenCalledTimes(1);

        light.hass = createHass('switch.a', { attributes: { ['device_class']: 'outlet' } }).hass;
        await flush();
        expect(getIcon).toHaveBeenCalledTimes(2);
        expect(light.getIcon()).toBe('mdi:power-plug');
        getIcon.mockRestore();
    });
});

describe('LightController.getIcon of a missing entity', () => {
    it('should look for the icon again when the state of the entity comes', async () => {
        const getIcon = jest.spyOn(IconHelper, 'getEntityIcon');
        const light = new LightController('switch.a');
        const { hass } = createHass('switch.a', { attributes: { ['device_class']: 'outlet' } });

        light.hass = { ...hass, states: {} };
        light.hass = { ...hass, states: {} };
        expect(getIcon).toHaveBeenCalledTimes(1);

        light.hass = hass;
        await flush();
        expect(getIcon).toHaveBeenCalledTimes(2);
        expect(light.getIcon()).toBe('mdi:power-plug');
        getIcon.mockRestore();
    });
});

describe('AreaLightController.getIcon', () => {
    it('should use the loaded icon of a single entity and notify about it', async () => {
        const { hass } = createHass('switch.area_single', {});
        const area = new AreaLightController(hass, ['switch.area_single'], new Color(255, 255, 255));
        const callback = jest.fn();
        area.registerOnPropertyChanged('test', callback);

        area.hass = hass;
        await flush();

        expect(area.getIcon()).toBe('mdi:toggle-switch-variant');
        expect(callback).toHaveBeenCalledTimes(1);
    });

    it('should use the title and icon of the group replaced by its lights and notify about them', async () => {
        const { hass } = createHass('switch.title_group', {});
        hass.states['switch.title_a'] = { ...hass.states['switch.title_group'], attributes: { icon: 'mdi:lamp' } };
        hass.states['switch.title_b'] = hass.states['switch.title_a'];
        const area = new AreaLightController(hass, ['switch.title_a', 'switch.title_b'], new Color(255, 255, 255), undefined, ['switch.title_group']);
        const callback = jest.fn();
        area.registerOnPropertyChanged('test', callback);

        area.hass = hass;
        expect(area.getIcon()).toBe(IconHelper.getIcon(2)); // the icon of the group is not loaded yet
        await flush();

        expect(area.getTitle().resolveToString()).toBe('switch.title_group');
        expect(area.getIcon()).toBe('mdi:toggle-switch-variant');
        expect(callback).toHaveBeenCalledTimes(1);
        expect(area.count).toBe(2);

        area.unregisterOnPropertyChanged('test');
        area.hass = { ...hass, states: { ...hass.states, 'switch.title_group': { ...hass.states['switch.title_group'], state: 'on' } } };
        await flush();
        expect(callback).toHaveBeenCalledTimes(1);
    });
});
