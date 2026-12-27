import { computeDomain } from '../ha/common/entity/compute_domain';
import { HomeAssistant } from '../ha/types';
import { HassEntityIcons, HassIconCategory, HassLightEntity } from '../types/types-hass';
import { ConsoleLogger } from './console-logger';
import { HassWsClient } from './hass-ws-client';
import { ViewUtils } from './view-utils';

const log = new ConsoleLogger('IconHelper');

export class IconHelper {
    private static readonly DefaultOneIcon = 'mdi:lightbulb';
    private static readonly DefaultTwoIcon = 'mdi:lightbulb-multiple';
    private static readonly DefaultMoreIcon = 'mdi:lightbulb-group';
    private static readonly HueOneIcon = 'hue:bulb-classic';
    private static readonly HueTwoIcon = 'hue:bulb-group-classic';
    private static readonly HueThreeIcon = 'hue:bulb-group-classic-3';
    private static readonly HueMoreIcon = 'hue:bulb-group-classic-4';

    /** Prefix of all light bulb icons in HA (`mdi:lightbulb-group`, `mdi:lightbulb-on`, ...). */
    private static readonly BulbIconPrefix = 'mdi:lightbulb';

    /** Icons loaded from Home Assistant (they don't change until the page is reloaded), shared by all entities. */
    private static readonly _loadedIcons: Record<string, Promise<unknown>> = {};

    /** @returns automatic icon that should be used for given count of lights. */
    public static getIcon(lightCount: number) {
        const hasHueIcons = ViewUtils.hasHueIcons();
        let lightIcon: string;

        if (lightCount <= 1) {
            lightIcon = hasHueIcons ? IconHelper.HueOneIcon : IconHelper.DefaultOneIcon;
        }
        else if (lightCount <= 2) {
            lightIcon = hasHueIcons ? IconHelper.HueTwoIcon : IconHelper.DefaultTwoIcon;
        }
        else if (lightCount <= 3) {
            lightIcon = hasHueIcons ? IconHelper.HueThreeIcon : IconHelper.DefaultMoreIcon;
        }
        else {
            lightIcon = hasHueIcons ? IconHelper.HueMoreIcon : IconHelper.DefaultMoreIcon;
        }

        return lightIcon;
    }

    /**
     * Finds the icon Home Assistant shows for an entity without its own icon - always the one for the state 'on'.
     * Same order as `entityIcon` in HA frontend (`data/icons.ts`): icon from the integration, then the icon of the domain and device class.
     * @returns the icon or null, when the automatic icon should be used (a light without an icon from its integration, or when that icon is only another light bulb).
     */
    public static async getEntityIcon(entityId: string, entity: HassLightEntity, hass: HomeAssistant): Promise<string | null> {
        const domain = computeDomain(entityId);
        const entry = hass.entities?.[entityId];

        if (entry?.platform && entry.translation_key) {
            const icons = await IconHelper.loadIcons<Record<string, Record<string, HassEntityIcons>>>('entity', entry.platform, hass);
            const icon = IconHelper.getOnIcon(icons?.[domain]?.[entry.translation_key]);
            // instead of another bulb, a light keeps the automatic icon (Hue bulb when hass-hue-icons are installed)
            if (icon && !(domain === 'light' && icon.startsWith(IconHelper.BulbIconPrefix))) {
                return icon;
            }
        }

        // the domain has only a generic bulb for lights
        if (domain === 'light')
            return null;

        const icons = await IconHelper.loadIcons<Record<string, HassEntityIcons>>('entity_component', domain, hass);
        return IconHelper.getOnIcon(icons?.[entity.attributes.device_class ?? '_'] ?? icons?.['_']);
    }

    private static getOnIcon(icons: HassEntityIcons | undefined): string | null {
        return icons?.state?.['on'] ?? icons?.default ?? null;
    }

    private static loadIcons<TIcons>(category: HassIconCategory, integration: string, hass: HomeAssistant): Promise<TIcons | null> {
        const key = `${category}.${integration}`;
        IconHelper._loadedIcons[key] ??= new HassWsClient(hass).getIcons<TIcons>(category, integration).catch(error => {
            // the automatic icon is used instead - the failure stays cached, so an unsupported command isn't repeated for every entity
            log.warn(`Icons of '${integration}' could not be loaded.`, error);
            return null;
        });
        return IconHelper._loadedIcons[key] as Promise<TIcons | null>;
    }
}
