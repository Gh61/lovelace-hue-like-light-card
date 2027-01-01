import { HomeAssistant } from '../ha/types';
import { Action } from '../types/functions';

/**
 * Parts of the page that are not in every Home Assistant. Options that need them are offered only when they are available.
 */
export class EditorFeatures {
    private static readonly MushroomSliderName = 'mushroom-slider';

    private static readonly _loadedCallbacks = new Set<Action>();
    private static _isWatching = false;

    public static hasMushroom(): boolean {
        return !!customElements.get(EditorFeatures.MushroomSliderName);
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
        if (!EditorFeatures.hasMushroom()) {
            customElements.whenDefined(EditorFeatures.MushroomSliderName).then(() => EditorFeatures._loadedCallbacks.forEach(callback => callback()));
        }
    }
}
