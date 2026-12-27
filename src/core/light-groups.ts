import { HomeAssistant } from '../ha/types';
import { HassLightEntity } from '../types/types-hass';

/**
 * Reads members of entities that represent a group of lights (Home Assistant light group, Hue room or zone, ...).
 */
export class LightGroups {
    /** Platform of the groups created by the user in Home Assistant. */
    private static readonly HaGroupPlatform = 'group';

    /**
     * @returns IDs of the direct members, or null when the entity isn't a group or its members are not known.
     */
    public static getMemberIds(entityId: string, hass: HomeAssistant): string[] | null {
        const attributes = (hass.states[entityId] as HassLightEntity | undefined)?.attributes;

        // since HA 2026.4 - filled by Home Assistant itself, for now only for some integrations (MQTT, ZHA, ...)
        const groupEntities = attributes?.group_entities;
        if (Array.isArray(groupEntities) && groupEntities.length)
            return LightGroups.areSegments(entityId, groupEntities, hass) ? null : groupEntities;

        // filled by the integration (HA light group, Hue room or zone, ...), missing when the group is unavailable
        const entityIds = attributes?.entity_id;
        return Array.isArray(entityIds) && entityIds.length ? entityIds : null;
    }

    /**
     * @returns whether the entity is known to be a group, even when its members are not known.
     */
    public static isGroup(entityId: string, hass: HomeAssistant): boolean {
        const attributes = (hass.states[entityId] as HassLightEntity | undefined)?.attributes;
        return attributes?.is_hue_group === true
            || attributes?.is_deconz_group === true
            || hass.entities?.[entityId]?.platform === LightGroups.HaGroupPlatform
            || LightGroups.getMemberIds(entityId, hass) != null;
    }

    /**
     * Replaces the group by its lights, nested groups included.
     * @returns IDs of the lights, each of them once - also of those without a state. An entity that can't be expanded is returned as it is.
     */
    public static expand(entityId: string, hass: HomeAssistant): string[] {
        const lights = LightGroups.collectLights(entityId, hass, new Set<string>());
        // groups that contain only each other have no lights
        return lights.length ? lights : [entityId];
    }

    /**
     * @param visited IDs of the already processed entities (a light can be in more groups, groups can contain each other).
     */
    private static collectLights(entityId: string, hass: HomeAssistant, visited: Set<string>): string[] {
        if (visited.has(entityId))
            return [];

        visited.add(entityId);
        return LightGroups.getMemberIds(entityId, hass)?.flatMap(id => LightGroups.collectLights(id, hass, visited)) ?? [entityId];
    }

    /**
     * `group_entities` contains also segments of a single light (WLED, LIFX, Hue gradient lights) - these belong to the same device as the light.
     * Disabled segments are listed too, but they are not registered in `hass.entities` and have no state.
     */
    private static areSegments(entityId: string, memberIds: string[], hass: HomeAssistant): boolean {
        const deviceId = hass.entities?.[entityId]?.device_id;
        return !!deviceId && memberIds.every(id => {
            const member = hass.entities[id];
            return member ? member.device_id === deviceId : !hass.states[id];
        });
    }
}
