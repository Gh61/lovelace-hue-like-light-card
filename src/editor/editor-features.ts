import { HomeAssistant } from '../ha/types';
import { Action } from '../types/functions';

/**
 * Parts of the page that are not in every Home Assistant. Options that need them are offered only when they are available.
 */
export class EditorFeatures {
    private static readonly MushroomSliderName = 'mushroom-slider';
    /** card-mod and its successor UI eXtension, both read the `card_mod` option. */
    private static readonly CardModNames = ['card-mod', 'uix-node'];

    private static readonly _loadedCallbacks = new Set<Action>();
    private static _isWatching = false;

    public static hasMushroom(): boolean {
        return !!customElements.get(EditorFeatures.MushroomSliderName);
    }

    public static hasCardMod(): boolean {
        return EditorFeatures.CardModNames.some(name => !!customElements.get(name));
    }

    public static hasScenePresets(hass: HomeAssistant): boolean {
        return !!hass.services?.scene_presets;
    }

    /**
     * Other cards can be loaded later than this one.
     * @returns function that removes the callback.
     */
    public static onLoaded(callback: Action): Action {
        EditorFeatures.watch();
        EditorFeatures._loadedCallbacks.add(callback);
        return () => EditorFeatures._loadedCallbacks.delete(callback);
    }

    /** Only once for the page, waiting for an element that never comes can't be cancelled. */
    private static watch(): void {
        if (EditorFeatures._isWatching)
            return;

        EditorFeatures._isWatching = true;
        [EditorFeatures.MushroomSliderName, ...EditorFeatures.CardModNames]
            .filter(name => !customElements.get(name))
            .forEach(name => customElements.whenDefined(name).then(() => EditorFeatures._loadedCallbacks.forEach(callback => callback())));
    }
}
