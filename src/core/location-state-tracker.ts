import { ConsoleLogger } from './console-logger';

const log = new ConsoleLogger('LocationStateTracker');

/*
 * This class will monitor changes in window.history.state by overriding pushState and replaceState methods.
 */
export class LocationStateTracker {
    private static _isHistoryOverriden = false;

    /**
     * Overrides window.history pushState and replaceState methods, so they fire respective event on window object, replaceState also one before the change.
     * _Pun intended_ xD
     */
    public static overrideHistory(): void {
        if (LocationStateTracker._isHistoryOverriden)
            return;

        const { pushState, replaceState } = window.history;

        window.history.pushState = function (...args) {
            pushState.apply(window.history, args);
            window.dispatchEvent(new Event('pushstate'));
        };

        window.history.replaceState = function (...args) {
            window.dispatchEvent(new Event('beforereplacestate')); // the old URL is still there
            replaceState.apply(window.history, args);
            window.dispatchEvent(new Event('replacestate'));
        };

        log.debug('History overriden');
    }
}