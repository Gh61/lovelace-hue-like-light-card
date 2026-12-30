import { Action, Action1, Func } from '../types/functions';

/**
 * History state of the dialog levels. HA pattern (HA 2026.9: `src/panels/config/automation/add-automation-element-dialog.ts`,
 * handled by `src/state/url-sync-mixin.ts`): the dialog manager pushes `{ dialog: <tag> }`, the dialog pushes
 * `{ dialogData: {} }` as its root level and `{ dialogData: { lightDetail: true } }` for the light detail.
 */
export interface DialogHistoryState {
    dialogData?: {
        lightDetail?: boolean;
    };
    /**
     * Set by HA on the entry from which a dialog was opened - also on our levels, when the dialog is shown again while
     * it's open, and before HA 2027.1 under a stacked dialog.
     */
    opensDialog?: boolean;
}

/** What `DialogHistory` needs from its dialog. */
export interface IDialogHistoryHost {
    isOpen: Func<boolean>;
    isDetailOpen: Func<boolean>;
    /** Hides the light detail, the dialog stays open. */
    hideDetail: Action;
    /** Hides the dialog, its history entries are not left yet. */
    hide: Action;
    /** Closes the dialog for good (`dialog-closed`), no inner history entries are left. */
    close: Action;
}

/**
 * Levels of the Hue screen (root, light detail) in the browser history, so the browser back closes one level at a time.
 * HA owns the history: on the browser back it calls `closeDialog` of the dialog, which is handled here.
 */
export class DialogHistory {
    private readonly _host: IDialogHistoryHost;
    /** Resolve the promises HA is waiting for before it leaves the page. */
    private readonly _closeWaiters: Action1<boolean>[] = [];
    /** The light detail was shown since the dialog was shown - its entry can be ahead, after the detail is closed. */
    private _hasDetailEntry = false;

    public constructor(host: IDialogHistoryHost) {
        this._host = host;
    }

    private static getState(): DialogHistoryState | null {
        return window.history.state as DialogHistoryState | null;
    }

    private static pushState(state: DialogHistoryState) {
        window.history.pushState(state, '');
    }

    /** The dialog is shown - adds its root level, the inner levels are pushed on top of it. */
    public pushRoot(): void {
        // shown again before it was closed - HA must not leave the page when this show is closed
        this.resolveCloseWaiters(false);
        this._hasDetailEntry = false;
        DialogHistory.pushState({ dialogData: {} });
    }

    /** The light detail is shown - one history entry, so the browser back closes only the detail. */
    public pushDetail(): void {
        // a closed stacked dialog (e.g. more-info) leaves its marks here: HA re-pushes its own `{ dialog }` state or keeps
        // `opensDialog` on our entry - make it our clean root level again, so returning to it never closes the dialog
        const rootState: DialogHistoryState = { dialogData: {} };
        window.history.replaceState(rootState, '');
        DialogHistory.pushState({ dialogData: { lightDetail: true } });
        this._hasDetailEntry = true;
    }

    /** Leaves the light detail level, HA then calls `closeDialog` with the root state. */
    public leaveDetail(): void {
        window.history.back();
    }

    /** The user closed the dialog (scrim, Esc, close button) - closes all levels. */
    public closeByUser(): void {
        if (DialogHistory.getState()?.dialogData) {
            this.startClosing();
        }
        else {
            this.finishClosing();
        }
    }

    /**
     * Called by the HA dialog manager - from the browser back / forward, or directly when HA closes all dialogs before it leaves
     * the page. Unwinds the dialog levels the way HA dialogs do.
     * @param historyState the entry the user navigated to (missing when that entry has `opensDialog` and no other dialog is on top of this one).
     * @returns `false` while the dialog stays open or the history is cleaned up, `true` when the dialog is closed for good.
     * When HA is leaving the page, the promise is resolved after that - HA 2027.1 waits for it, `false` would cancel the navigation.
     */
    public closeByHass(historyState?: DialogHistoryState): Promise<boolean> | boolean {
        const level = historyState ?? DialogHistory.getState();
        if (!level?.dialogData) {
            this.finishClosing();
            return true;
        }

        const isBrowserBack = !!historyState || !!level.opensDialog;
        if (!isBrowserBack) {
            const closed = new Promise<boolean>(resolve => this._closeWaiters.push(resolve));
            if (this._host.isOpen()) {
                this.startClosing();
            }
            return closed;
        }

        // closing in progress - keep unwinding the inner history entries down to the dialog state of HA
        if (!this._host.isOpen()) {
            window.history.back();
            return false;
        }

        if (this._host.isDetailOpen()) {
            if (!level.dialogData.lightDetail) {
                this._host.hideDetail();
            }
            else if (!historyState) {
                // HA before 2027.1 leaves an extra entry after a stacked dialog closed by X (https://github.com/home-assistant/frontend/pull/56486),
                // the user went back from it to the level that is already shown - skip it. Remove when the minimum is HA 2027.1.
                window.history.back();
            }
            return false;
        }

        // the browser forward to the light detail that is already closed - return, as HA does for closed dialogs
        // (without the entry, it's the browser back to a detail from before the dialog was shown again)
        if (level.dialogData.lightDetail && this._hasDetailEntry) {
            window.history.back();
            return false;
        }

        // with the state = navigated back from a dialog stacked on top of this one - nothing to leave
        if (!historyState) {
            this.startClosing();
        }
        return false;
    }

    /** Hides the dialog now and lets the history unwind, HA calls `closeDialog` for every entry on the way. */
    private startClosing() {
        this._host.hide();
        window.history.back();
    }

    private finishClosing() {
        this._host.close();
        this.resolveCloseWaiters(true);
    }

    private resolveCloseWaiters(isClosed: boolean) {
        this._closeWaiters.splice(0).forEach(resolve => resolve(isClosed));
    }
}
