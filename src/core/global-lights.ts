import { HomeAssistant } from '../ha/types';
import { HassLightEntity } from '../types/types-hass';
import { ConsoleLogger } from './console-logger';
import { GroupLightController } from './group-light-controller';
import { LightController } from './light-controller';
import { LightGroups } from './light-groups';

const log = new ConsoleLogger('GlobalLights');

/**
 * Static class making LightContainer instances global.
 */
export class GlobalLights {
    /** Custom integrations whose groups change only their lit lights themselves. */
    private static readonly RelativeGroupPlatforms = [
        'relative_light_group', // https://github.com/Cheerpipe/ha-relative-light-group
        'relative_brightness_light_group' // https://github.com/oscarb/relative-brightness-light-group
    ];

    private static _containers:Record<string, LightController> = {};

    public static getLightContainer(entity_id: string, hass: HomeAssistant): LightController {
        let instance = GlobalLights._containers[entity_id];
        if (!instance) {
            log.trace(() => `Creating instance for '${entity_id}'`);
            instance = GlobalLights.needsGroupController(entity_id, hass) ? new GroupLightController(entity_id) : new LightController(entity_id);
            GlobalLights._containers[entity_id] = instance;
        }
        else {
            log.trace(() => `Reusing instance for '${entity_id}'`);
        }
        return instance;
    }

    /**
     * @returns whether the entity is a group of lights that needs `GroupLightController` - also when it isn't known yet, because an unavailable entity has no members in its state.
     */
    private static needsGroupController(entity_id: string, hass: HomeAssistant): boolean {
        if (GlobalLights.RelativeGroupPlatforms.includes(hass.entities?.[entity_id]?.platform ?? ''))
            return false;

        const entity = hass.states[entity_id] as HassLightEntity | undefined;
        return !entity || entity.state === 'unavailable' || LightGroups.isGroup(entity_id, hass);
    }
}
