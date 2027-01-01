import { computeDomain } from '../ha/common/entity/compute_domain';

/** Item of a list in the config (a light or scene) with its own settings. */
export interface EditorItemConfig {
    readonly entity: string;
    readonly [key: string]: unknown;
}

/**
 * Items of the lists in the config. An item without own settings is only the ID of its entity.
 */
export class EditorItem {
    /**
     * @returns the item as an object, or null when the card can't use it.
     */
    public static parse(plain: unknown, domains: readonly string[]): EditorItemConfig | null {
        const item = typeof plain === 'string' ? { entity: plain } : plain as EditorItemConfig | null | undefined;
        return typeof item?.entity === 'string' && domains.includes(computeDomain(item.entity)) ? item : null;
    }

    /**
     * @param value New value of the setting, undefined removes it.
     * @returns new item for the config, the given one isn't changed.
     */
    public static with(item: EditorItemConfig, key: string, value: unknown): string | EditorItemConfig {
        const result: Record<string, unknown> & EditorItemConfig = { ...item, [key]: value };
        if (value === undefined) {
            delete result[key];
        }
        return Object.keys(result).length === 1 ? result.entity : result;
    }
}
