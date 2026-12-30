import { STATE_RUNNING } from 'home-assistant-js-websocket';
import { HomeAssistant } from '../ha/types';

export function nameof<TObject>(obj: TObject, key: keyof TObject): string;
export function nameof<TObject>(key: keyof TObject): string;
export function nameof(key1: unknown, key2?: unknown): unknown {
    return key2 ?? key1;
}

/**
 * Ensures that given entityId is under expectedDomain, else throws exception.
 */
export function ensureEntityDomain(entityId: string, expectedDomain: string, ...expectedDomains: string[]) {
    expectedDomains.unshift(expectedDomain);

    const domain = entityId.split('.')[0];
    if (expectedDomains.indexOf(domain) < 0)
        throw new Error(`Unsupported entity type: ${domain} (in '${entityId}'). Supported type(s): '${expectedDomains.join('\', \'')}'.`);
}

/**
 * Home Assistant gives a state to every enabled entity from its registry when it starts, so a registered entity is only not loaded yet.
 * An entity that isn't registered (no unique ID, e.g. a group from YAML) can still come until Home Assistant is running.
 * @returns whether the entity doesn't exist or is disabled (disabled entities are not in `hass.entities`).
 */
export function isEntityNotFound(hass: HomeAssistant, entityId: string): boolean {
    const { states, entities, config } = hass;
    return !states[entityId] && config?.state === STATE_RUNNING && !!entities && !entities[entityId];
}

/**
 * @returns new array from passed array, but with only first occurrence of every item.
 */
export function removeDuplicates<T>(array: Array<T>): Array<T> {
    return array.filter(function (elem, index, self) {
        return index === self.indexOf(elem);
    });
}

/**
 * In place removal of passed items from given array.
 */
export function removeFrom<T>(array: Array<T>, ...items: Array<T>): void {
    items.forEach(i => {
        const index = array.indexOf(i);
        if (index >= 0) {
            array.splice(index, 1);
        }
    });
}

/**
 * @returns given text without diacritics, using normalized state for removal.
 */
export function removeDiacritics(str: string): string {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * @returns the enum value matching the plain config value.
 * @throws Error naming the option, the bad value and the allowed values.
 */
export function tryParseEnum<T>(enumType: Record<string, T>, plain: string, name: string): T {
    let helpValues = '';
    for (const value in enumType) {
        const enumValue = (enumType)[value];
        if (plain === enumValue)
            return plain as T;

        helpValues += `'${enumValue}', `;
    }

    throw new Error(`${name} '${plain}' was not recognized. Allowed values are: ${helpValues}`);
}
