import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { Action } from '../types/functions';

/**
 * What is open in the visual editor. The card in the preview of the edit dialog reads it to show what is being edited.
 */
export class EditorState {
    private static _editedConfig?: string;
    private static _isHueScreenOpen = false;
    private static readonly _listeners = new Set<Action>();

    /** HA creates a new preview for every change of the config, so only the change of the open section is announced. */
    public static set(config: LovelaceCardConfig, isHueScreenOpen: boolean): void {
        EditorState._editedConfig = EditorState.serialize(config);
        EditorState.setHueScreenOpen(isHueScreenOpen);
    }

    public static clear(): void {
        EditorState._editedConfig = undefined;
        EditorState.setHueScreenOpen(false);
    }

    /**
     * @returns whether the settings of the Hue Screen are open for the card with this config. There can be more cards in the preview.
     */
    public static isHueScreenOpen(config: unknown): boolean {
        return EditorState._isHueScreenOpen && EditorState._editedConfig === EditorState.serialize(config);
    }

    /** @returns Action to stop listening. */
    public static onChanged(listener: Action): Action {
        EditorState._listeners.add(listener);
        return () => EditorState._listeners.delete(listener);
    }

    /**
     * Workaround: card-mod (4.2.1, `hui-card-element-editor.ts` in https://github.com/thomasloven/lovelace-card-mod) and UI eXtension
     * remove their options from the config for the editor, also from its items, but the preview gets them.
     * No issue about it was found in their repositories. Not needed when they leave the options to the editors.
     */
    private static serialize(config: unknown): string {
        return JSON.stringify(config, (key, value) => key === 'card_mod' || key === 'uix' ? undefined : value);
    }

    private static setHueScreenOpen(value: boolean): void {
        if (EditorState._isHueScreenOpen !== value) {
            EditorState._isHueScreenOpen = value;
            EditorState._listeners.forEach(listener => listener());
        }
    }
}
