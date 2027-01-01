import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { HueLikeLightCardConfigInterface } from '../types/types-config';
import { OptionParsers, ParsedOptions } from './option-parsers';

export type CardOption = keyof HueLikeLightCardConfigInterface;

/**
 * Config of the card as the editor sees it. The plain config is never changed, every change creates a copy of it.
 * Unknown options and values that the card doesn't accept stay in the config until the user replaces them.
 */
export class EditorConfig {
    private readonly _values: Partial<ParsedOptions> = {};
    private readonly _invalidOptions = new Set<CardOption>();
    private readonly _resolved = new Map<string, unknown>();

    public constructor(public readonly plain: LovelaceCardConfig) {
        for (const key of Object.keys(plain)) {
            // null is the same as a missing option, as in the card
            if (plain[key] == null || !EditorConfig.isCardOption(key))
                continue;

            try {
                (this._values as Record<string, unknown>)[key] = OptionParsers[key](plain[key]);
            }
            catch {
                this._invalidOptions.add(key);
            }
        }
    }

    public static isCardOption(key: string): key is CardOption {
        return Object.prototype.hasOwnProperty.call(OptionParsers, key);
    }

    /**
     * @returns the value as the card understands it, or undefined when the option isn't set or its value is invalid.
     */
    public get<K extends CardOption>(option: K): ParsedOptions[K] | undefined {
        return this._values[option];
    }

    /**
     * @returns whether the option is set to a value that the card doesn't accept or the editor can't show.
     */
    public isInvalid(option: CardOption): boolean {
        return this._invalidOptions.has(option);
    }

    /**
     * Remembers a value created from the config by the classes of the card, which write a warning to the console every time
     * a deprecated option is read.
     */
    public resolveOnce<T>(key: string, resolve: () => T): T {
        if (!this._resolved.has(key)) {
            this._resolved.set(key, resolve());
        }
        return this._resolved.get(key) as T;
    }

    /**
     * @param value New value of the option, undefined removes it.
     * @param replaced Options removed by the change, the option takes the place of the first of them.
     * @returns copy of the plain config with the change, the order of the other options is kept.
     */
    public with(option: CardOption, value: unknown, replaced: CardOption[] = []): LovelaceCardConfig {
        const keys = Object.keys(this.plain);
        const place = keys.includes(option) ? option : keys.find(key => replaced.includes(key as CardOption));

        const result: Record<string, unknown> = {};
        for (const key of keys) {
            if (key === place) {
                result[option] = value;
            }
            else if (key !== option && !replaced.includes(key as CardOption)) {
                result[key] = this.plain[key];
            }
        }
        if (place == null) {
            result[option] = value;
        }

        if (value === undefined) {
            delete result[option];
        }
        return result as LovelaceCardConfig;
    }
}
