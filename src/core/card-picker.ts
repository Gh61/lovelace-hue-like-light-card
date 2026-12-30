import { computeDomain } from '../ha/common/entity/compute_domain';
import { getEntityAreaId } from '../ha/common/entity/context/get_entity_context';
import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { HomeAssistant } from '../ha/types';
import { Consts } from '../types/consts';
import { removeDuplicates } from '../types/extensions';
import { HassCustomCardSuggestion } from '../types/types-hass';
import { LightGroups } from './light-groups';

/**
 * Configs offered by the Home Assistant dialog for adding a card.
 */
export class CardPicker {
    private static readonly CardType = 'custom:' + Consts.CardElementName;

    /**
     * Config for the preview of the card, also used for the card added from it. Prefers lights that are on (the preview shows
     * their colors) and whole areas: the area with the most lights on, a light that is on, the area with the most lights, any light.
     * Hidden and configuration lights are skipped only in this choice, a card with an area contains all its lights.
     * @param entityIds IDs of the entities to choose from, the preferred ones first.
     * @returns config without lights when there are none (the card can't be created from it).
     */
    public static getStubConfig(hass: HomeAssistant, entityIds: string[]): LovelaceCardConfig {
        const lights = entityIds.filter(id => CardPicker.isRegularLight(hass, id));
        const lightsOn = lights.filter(id => hass.states[id]?.state === 'on');

        for (const candidates of [lightsOn, lights]) {
            const area = CardPicker.getMostFrequentArea(hass, candidates);
            if (area)
                return CardPicker.getAreaConfig(hass, area);

            if (candidates.length)
                return CardPicker.getEntityConfig(hass, candidates[0]);
        }

        return { type: CardPicker.CardType };
    }

    /**
     * @returns the card offered for the entity, or null when the entity isn't a light.
     */
    public static getEntitySuggestion(hass: HomeAssistant, entityId: string): HassCustomCardSuggestion | null {
        if (computeDomain(entityId) !== 'light')
            return null;

        return { config: CardPicker.getEntityConfig(hass, entityId) };
    }

    /**
     * @returns config with the light. A group is replaced by its lights, but still turns them on and off at once.
     */
    private static getEntityConfig(hass: HomeAssistant, entityId: string): LovelaceCardConfig {
        const config = { type: CardPicker.CardType, entity: entityId };
        return CardPicker.isExpandable(hass, entityId)
            ? { ...config, expandGroups: true, groupEntity: entityId }
            : config;
    }

    /**
     * An area often contains a group (e.g. a Hue room) together with its lights - the group is replaced by them, so the card doesn't
     * show it as another light. A group with all the lights of the area turns them on and off at once.
     * @returns config with the area. The groups are kept when any of them has lights from other areas, those would be added to the card.
     */
    private static getAreaConfig(hass: HomeAssistant, area: string): LovelaceCardConfig {
        const config = { type: CardPicker.CardType, area };

        const areaLights = Object.keys(hass.entities)
            .filter(id => computeDomain(id) === 'light' && CardPicker.getArea(hass, id) === area);
        const groups = areaLights.filter(id => CardPicker.isExpandable(hass, id));
        if (!groups.length)
            return config;

        const lights = removeDuplicates(areaLights.flatMap(id => CardPicker.getGroupLights(hass, id)));
        const isFromOtherArea = (id: string) => (CardPicker.getArea(hass, id) ?? area) !== area;
        if (lights.some(isFromOtherArea))
            return config;

        const groupEntity = groups.find(id => CardPicker.getGroupLights(hass, id).length === lights.length);
        return groupEntity
            ? { ...config, expandGroups: true, groupEntity }
            : { ...config, expandGroups: true };
    }

    private static getArea(hass: HomeAssistant, entityId: string): string | undefined {
        return getEntityAreaId(entityId, hass.entities, hass.devices);
    }

    private static isExpandable(hass: HomeAssistant, entityId: string): boolean {
        return !CardPicker.getGroupLights(hass, entityId).includes(entityId);
    }

    /**
     * Has to give the same lights as the `expandGroups` option of the card.
     * @returns IDs of the lights of the group without the disabled ones, or the entity itself when it isn't a group or has no such light.
     */
    private static getGroupLights(hass: HomeAssistant, entityId: string): string[] {
        const lights = LightGroups.expand(entityId, hass).filter(id => hass.states[id] || hass.entities[id]);
        return lights.length ? lights : [entityId];
    }

    /**
     * @returns whether the entity is a light meant for the user - not hidden and not a part of the settings of a device (e.g. its status LED).
     */
    private static isRegularLight(hass: HomeAssistant, entityId: string): boolean {
        const entry = hass.entities[entityId];
        return computeDomain(entityId) === 'light' && !entry?.hidden && !entry?.entity_category;
    }

    /**
     * A group isn't counted next to its own lights in the same area.
     * @returns ID of the area with the most of the lights (the first one of equal areas), or null when none of them is in an area.
     */
    private static getMostFrequentArea(hass: HomeAssistant, lightIds: string[]): string | null {
        const counts = new Map<string, number>();
        lightIds.forEach(id => {
            const area = CardPicker.getArea(hass, id);
            const isNextToItsLights = LightGroups.getMemberIds(id, hass)
                ?.some(member => lightIds.includes(member) && CardPicker.getArea(hass, member) === area);
            if (area && !isNextToItsLights) {
                counts.set(area, (counts.get(area) ?? 0) + 1);
            }
        });

        let result: string | null = null;
        counts.forEach((count, area) => {
            if (result == null || count > counts.get(result)!) {
                result = area;
            }
        });
        return result;
    }
}
