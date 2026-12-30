import { DialogHistory } from '../src/core/dialog-history';

/**
 * HA calls `closeByHass` (through `HueDialog.closeDialog`) with the history entry the user navigated to,
 * or without one when it asks to close.
 */
describe('DialogHistory', () => {
    const createHistory = (isOpen: boolean, isDetailOpen: boolean) => {
        const dialog = { isOpen, isDetailOpen, closedCount: 0 };
        const history = new DialogHistory({
            isOpen: () => dialog.isOpen,
            isDetailOpen: () => dialog.isDetailOpen,
            hideDetail: () => dialog.isDetailOpen = false,
            hide: () => dialog.isOpen = false,
            close: () => {
                dialog.isOpen = false;
                dialog.isDetailOpen = false;
                dialog.closedCount++;
            }
        });
        return { history, dialog };
    };

    let back: jest.SpyInstance;
    let pushState: jest.SpyInstance;
    beforeEach(() => {
        back = jest.spyOn(window.history, 'back').mockImplementation(() => undefined);
        pushState = jest.spyOn(window.history, 'pushState').mockImplementation(() => undefined);
        window.history.replaceState(null, '');
    });
    afterEach(() => {
        back.mockRestore();
        pushState.mockRestore();
    });

    describe('levels', () => {
        it('should push the root level', () => {
            createHistory(true, false).history.pushRoot();

            expect(pushState).toHaveBeenCalledTimes(1);
            expect(pushState).toHaveBeenCalledWith({ dialogData: {} }, '');
        });

        it('should push the light detail on top of the root level (without the mark of a stacked dialog)', () => {
            window.history.replaceState({ dialogData: {}, opensDialog: true }, '');

            createHistory(true, false).history.pushDetail();

            expect(window.history.state).toEqual({ dialogData: {} });
            expect(pushState).toHaveBeenCalledWith({ dialogData: { lightDetail: true } }, '');
        });

        it('should make the entry of HA left by a stacked dialog the root level again', () => {
            window.history.replaceState({ dialog: 'hue-dialog' }, '');

            createHistory(true, false).history.pushDetail();

            expect(window.history.state).toEqual({ dialogData: {} });
            expect(pushState).toHaveBeenCalledWith({ dialogData: { lightDetail: true } }, '');
        });

        it('should leave the light detail through the history', () => {
            const { history, dialog } = createHistory(true, true);

            history.leaveDetail();

            expect(back).toHaveBeenCalledTimes(1);
            expect(dialog.isDetailOpen).toBe(true); // hidden when HA calls closeByHass
        });
    });

    describe('browser back', () => {
        it('should hide only the light detail when navigated back to the root level', () => {
            const { history, dialog } = createHistory(true, true);

            expect(history.closeByHass({ dialogData: {} })).toBe(false);

            expect(dialog).toEqual({ isOpen: true, isDetailOpen: false, closedCount: 0 });
            expect(back).not.toHaveBeenCalled();
        });

        it('should hide only the light detail when HA asks to close at the root entry (stacked dialog marker)', () => {
            const { history, dialog } = createHistory(true, true);
            window.history.replaceState({ dialogData: {}, opensDialog: true }, '');

            expect(history.closeByHass()).toBe(false);

            expect(dialog).toEqual({ isOpen: true, isDetailOpen: false, closedCount: 0 });
            expect(back).not.toHaveBeenCalled();
        });

        it('should stay open when navigated back from a stacked dialog', () => {
            const { history, dialog } = createHistory(true, false);

            expect(history.closeByHass({ dialogData: {} })).toBe(false);

            expect(dialog.isOpen).toBe(true);
            expect(back).not.toHaveBeenCalled();
        });

        it('should keep the light detail when navigated back from a stacked dialog', () => {
            const { history, dialog } = createHistory(true, true);

            expect(history.closeByHass({ dialogData: { lightDetail: true }, opensDialog: true })).toBe(false);

            expect(dialog).toEqual({ isOpen: true, isDetailOpen: true, closedCount: 0 });
            expect(back).not.toHaveBeenCalled();
        });

        it('should skip the extra entry left by a closed stacked dialog when the light detail is open', () => {
            const { history, dialog } = createHistory(true, true);
            window.history.replaceState({ dialogData: { lightDetail: true }, opensDialog: true }, '');

            expect(history.closeByHass()).toBe(false);

            expect(dialog).toEqual({ isOpen: true, isDetailOpen: true, closedCount: 0 });
            expect(back).toHaveBeenCalledTimes(1);
        });

        it('should close when navigated back from the extra entry left by a closed stacked dialog', () => {
            const { history, dialog } = createHistory(true, false);
            window.history.replaceState({ dialogData: {}, opensDialog: true }, '');

            expect(history.closeByHass()).toBe(false);

            expect(dialog.isOpen).toBe(false);
            expect(back).toHaveBeenCalledTimes(1);
        });

        it('should keep unwinding while closing is in progress', () => {
            const { history, dialog } = createHistory(false, false);

            expect(history.closeByHass({ dialogData: {} })).toBe(false);

            expect(back).toHaveBeenCalledTimes(1);
            expect(dialog.closedCount).toBe(0);
        });

        it('should keep unwinding over an entry marked by a stacked dialog while closing is in progress', () => {
            const { history } = createHistory(false, false);
            window.history.replaceState({ dialogData: {}, opensDialog: true }, '');

            expect(history.closeByHass()).toBe(false);

            expect(back).toHaveBeenCalledTimes(1);
        });

        it('should close for good at the HA dialog entry', () => {
            const { history, dialog } = createHistory(true, false);

            expect(history.closeByHass()).toBe(true);

            expect(dialog.closedCount).toBe(1);
            expect(back).not.toHaveBeenCalled();
        });
    });

    describe('browser forward', () => {
        it('should return from the entry of the closed light detail', () => {
            const { history, dialog } = createHistory(true, false);
            history.pushDetail();

            expect(history.closeByHass({ dialogData: { lightDetail: true } })).toBe(false);

            expect(dialog).toEqual({ isOpen: true, isDetailOpen: false, closedCount: 0 });
            expect(back).toHaveBeenCalledTimes(1);
        });

        it('should return from the entry of the closed light detail marked by a stacked dialog', () => {
            const { history, dialog } = createHistory(true, false);
            history.pushDetail();
            window.history.replaceState({ dialogData: { lightDetail: true }, opensDialog: true }, '');

            expect(history.closeByHass()).toBe(false);

            expect(dialog).toEqual({ isOpen: true, isDetailOpen: false, closedCount: 0 });
            expect(back).toHaveBeenCalledTimes(1);
        });
    });

    it('should close when navigated back to a light detail from before the dialog was shown again', () => {
        const { history, dialog } = createHistory(true, false);
        history.pushDetail();
        history.pushRoot();
        window.history.replaceState({ dialogData: { lightDetail: true }, opensDialog: true }, '');

        expect(history.closeByHass()).toBe(false);

        expect(dialog.isOpen).toBe(false);
        expect(back).toHaveBeenCalledTimes(1);
    });

    describe('HA is leaving the page', () => {
        it('should let HA wait until the history is unwound', async () => {
            const { history, dialog } = createHistory(true, true);
            window.history.replaceState({ dialogData: { lightDetail: true } }, '');
            const resolved = jest.fn();

            const closed = history.closeByHass() as Promise<boolean>;
            closed.then(resolved);
            // asked again meanwhile - must not go back twice
            const closedAgain = history.closeByHass();

            expect(dialog.isOpen).toBe(false);
            expect(back).toHaveBeenCalledTimes(1);

            // unwinding: the root level, then the entry of HA
            expect(history.closeByHass({ dialogData: {} })).toBe(false);
            expect(back).toHaveBeenCalledTimes(2);
            await Promise.resolve();
            expect(resolved).not.toHaveBeenCalled();
            expect(dialog.closedCount).toBe(0);

            window.history.replaceState({ opensDialog: true }, '');
            expect(history.closeByHass()).toBe(true);

            await expect(closed).resolves.toBe(true);
            await expect(closedAgain).resolves.toBe(true);
            expect(dialog.closedCount).toBe(1);
        });

        it('should wait for the closing started by the user', () => {
            const { history } = createHistory(false, false);
            window.history.replaceState({ dialogData: {} }, '');

            expect(history.closeByHass()).toBeInstanceOf(Promise);

            expect(back).not.toHaveBeenCalled();
        });

        it('should cancel it when the dialog is shown again before it is closed', async () => {
            const { history } = createHistory(true, false);
            window.history.replaceState({ dialogData: {} }, '');

            const closed = history.closeByHass();
            history.pushRoot();

            await expect(closed).resolves.toBe(false);
        });
    });

    describe('closed by the user', () => {
        it('should hide the dialog and unwind the inner entries first (also marked by a stacked dialog)', () => {
            const { history, dialog } = createHistory(true, true);
            window.history.replaceState({ dialogData: { lightDetail: true }, opensDialog: true }, '');

            history.closeByUser();

            expect(dialog.isOpen).toBe(false);
            expect(dialog.closedCount).toBe(0);
            expect(back).toHaveBeenCalledTimes(1);
        });

        it('should close for good without inner entries', () => {
            const { history, dialog } = createHistory(true, false);
            window.history.replaceState({ dialog: 'hue-dialog' }, '');

            history.closeByUser();

            expect(dialog.closedCount).toBe(1);
            expect(back).not.toHaveBeenCalled();
        });
    });
});
