import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';

/** Options that card-mod and UI eXtension take out of the config. */
type HiddenOptions = Pick<LovelaceCardConfig, 'card_mod' | 'uix'>;

/** Data they keep in the editor of the card. */
interface PatchedEditor extends HTMLElement {
    _cardModData?: { card?: unknown };
    _uixData?: HiddenOptions;
}

/**
 * Workaround (card-mod 4.2.1): card-mod and its successor UI eXtension patch the editor of every card. They remove their options from the config
 * given to the editor and put the original values back to every change, so the editor couldn't show them nor change them.
 * No issue about it was found in their repositories. Not needed when they leave the options to the editors that know them.
 * @see https://github.com/thomasloven/lovelace-card-mod/blob/master/src/patch/hui-card-element-editor.ts
 * @see https://github.com/Lint-Free-Technology/uix/blob/master/src/patch/hui-card-element-editor.ts
 */
export class EditorCardMod {
    /**
     * @returns config with the options hidden from the editor.
     */
    public static restore(editor: HTMLElement, config: LovelaceCardConfig): LovelaceCardConfig {
        const { _cardModData: cardModData, _uixData: uixData } = editor as PatchedEditor;
        const hidden: HiddenOptions = { card_mod: cardModData?.card ?? uixData?.card_mod, uix: uixData?.uix };
        const used = Object.entries(hidden).filter(([, value]) => value != null);
        return used.length ? { ...config, ...Object.fromEntries(used) } : config;
    }

    /** Has to be called before the changed config is sent to Home Assistant. */
    public static store(editor: HTMLElement, config: LovelaceCardConfig): void {
        const { _cardModData: cardModData, _uixData: uixData } = editor as PatchedEditor;
        if (cardModData) {
            cardModData.card = config.card_mod;
        }
        if (uixData) {
            uixData.card_mod = config.card_mod;
            uixData.uix = config.uix;
        }
    }
}
