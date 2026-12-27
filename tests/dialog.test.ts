import { render } from 'lit';
import { HueDialog, HueDialogParams } from '../src/controls/dialog';
import { ILightContainer } from '../src/types/types-interface';
import { ViewUtils } from '../src/core/view-utils';
import './mockup-ha-elements';

/**
 * `closeDialog` is the only logic of the Hue dialog that is not covered by the browser test's rendering:
 * HA calls it with the history entry the user navigated to (or without one when it asks to close).
 */
describe('HueDialog.closeDialog', () => {
    const createDialog = (open: boolean, detailOpen: boolean) => {
        const dialog = new HueDialog();
        const unregister = jest.fn();
         
        dialog['_open'] = open;
         
        dialog['_ctrl'] = { unregisterOnPropertyChanged: unregister } as never;
        if (detailOpen) {
             
            dialog['_selectedLights'].push({} as ILightContainer);
        }
        return { dialog, unregister };
    };
    const isDetailOpen = (dialog: HueDialog) => dialog['_selectedLights'].length > 0;

    let back: jest.SpyInstance;
    beforeEach(() => {
        back = jest.spyOn(window.history, 'back').mockImplementation(() => undefined);
        window.history.replaceState(null, '');
    });
    afterEach(() => back.mockRestore());

    it('should hide only the light detail when navigated back to the root level', () => {
        const { dialog } = createDialog(true, true);
        window.history.replaceState({ dialogData: { lightDetail: true } }, '');

        expect(dialog.closeDialog({ dialogData: {} })).toBe(false);

        expect(isDetailOpen(dialog)).toBe(false);
        expect(dialog['_open']).toBe(true);
        expect(back).not.toHaveBeenCalled();
    });

    it('should hide only the light detail when HA asks to close at the root entry (stacked dialog marker)', () => {
        const { dialog } = createDialog(true, true);
        window.history.replaceState({ dialogData: {}, opensDialog: true }, '');

        expect(dialog.closeDialog()).toBe(false);

        expect(isDetailOpen(dialog)).toBe(false);
        expect(dialog['_open']).toBe(true);
        expect(back).not.toHaveBeenCalled();
    });

    it('should stay open when navigated back from a stacked dialog', () => {
        const { dialog } = createDialog(true, false);

        expect(dialog.closeDialog({ dialogData: {} })).toBe(false);

        expect(dialog['_open']).toBe(true);
        expect(back).not.toHaveBeenCalled();
    });

    it('should hide and unwind the history when closed with inner entries', () => {
        const { dialog, unregister } = createDialog(true, true);
        window.history.replaceState({ dialogData: { lightDetail: true } }, '');

        expect(dialog.closeDialog()).toBe(false);

        expect(dialog['_open']).toBe(false);
        expect(back).toHaveBeenCalledTimes(1);
        expect(unregister).not.toHaveBeenCalled();
    });

    it('should keep unwinding while closing is in progress', () => {
        const { dialog } = createDialog(false, false);

        expect(dialog.closeDialog({ dialogData: {} })).toBe(false);

        expect(back).toHaveBeenCalledTimes(1);
    });

    it('should close for good at the HA dialog entry', () => {
        const { dialog, unregister } = createDialog(true, false);
        const closed: CustomEvent[] = [];
        dialog.addEventListener('dialog-closed', (ev) => closed.push(ev as CustomEvent), { once: true });

        expect(dialog.closeDialog()).toBe(true);

        expect(dialog['_open']).toBe(false);
        expect(unregister).toHaveBeenCalledTimes(1);
        expect(closed).toHaveLength(1);
        expect(closed[0].detail.dialog).toBe(HueDialog.ElementName);
        expect(back).not.toHaveBeenCalled();
    });
});

/**
 * HA keeps one dialog element for all cards - nothing of the previous card may stay in the next show.
 */
describe('HueDialog.showDialog', () => {
    const createParams = () => {
        const registered = new Set<string>();
        const params = {
            config: { getEntities: () => ({}), liveUpdate: true },
            lightController: {
                registerOnPropertyChanged: (id: string) => registered.add(id),
                unregisterOnPropertyChanged: (id: string) => registered.delete(id)
            },
            actionHandler: {}
        } as unknown as HueDialogParams;
        return { params, registered };
    };

    let pushState: jest.SpyInstance;
    beforeEach(() => {
        pushState = jest.spyOn(window.history, 'pushState').mockImplementation(() => undefined);
    });
    afterEach(() => pushState.mockRestore());

    it('should use only the params of the new card when re-shown', () => {
        const dialog = new HueDialog();
        const first = createParams();
        const second = createParams();

        dialog.showDialog(first.params);
        dialog.showDialog(second.params);

        expect(dialog['_config']).toBe(second.params.config);
        expect(dialog['_ctrl']).toBe(second.params.lightController);
        expect(dialog['_actionHandler']).toBe(second.params.actionHandler);
        expect(first.registered.size).toBe(0);
        expect(second.registered.size).toBe(1);
    });

    it('should drop the state, styles and elements of the previous show', () => {
        const dialog = new HueDialog();
        dialog.showDialog(createParams().params);
        const firstShowId = dialog['_showId'];
        dialog['_selectedLights'].push({} as ILightContainer);
        dialog['_backdropSet'] = true;
        dialog['_lightDetailElement'] = {} as never;
        dialog.style.setProperty('--any-theme-variable', 'red');

        dialog.showDialog(createParams().params);

        expect(dialog['_selectedLights']).toHaveLength(0);
        expect(dialog['_backdropSet']).toBe(false);
        expect(dialog['_lightDetailElement']).toBeNull();
        expect(dialog.style).toHaveLength(0);
        expect(dialog['_showId']).not.toBe(firstShowId); // the content is rendered into new elements
    });

    it('should ignore the late close of the replaced ha-dialog', () => {
        const dialog = new HueDialog();
        dialog.showDialog(createParams().params);
        const replaced = document.createElement('div');
        replaced.addEventListener('closed', ev => dialog['onDialogClosed'](ev));

        replaced.dispatchEvent(new Event('closed'));

        expect(dialog['_open']).toBe(true);
    });

    it('should close when the user closes the current ha-dialog', () => {
        const dialog = new HueDialog();
        dialog.showDialog(createParams().params);
        const closeDialog = jest.spyOn(dialog, 'closeDialog').mockReturnValue(true);
        const current = document.body.appendChild(document.createElement('div'));
        current.addEventListener('closed', ev => dialog['onDialogClosed'](ev));

        current.dispatchEvent(new Event('closed'));
        current.remove();

        expect(closeDialog).toHaveBeenCalledTimes(1);
    });

    it('should stop the slider session of the previous card', () => {
        const dialog = new HueDialog();
        dialog.showDialog(createParams().params);
        const stop = jest.spyOn(dialog['_sliderSession']!, 'stop');

        dialog.showDialog(createParams().params);

        expect(stop).toHaveBeenCalled();
    });

    it('should render new child elements for every show, but keep them while shown', () => {
        const createSwitch = jest.spyOn(ViewUtils, 'createSwitch').mockReturnValue('' as never);
        const createSlider = jest.spyOn(ViewUtils, 'createSlider').mockReturnValue('' as never);
        const createRenderParams = () => {
            const { params } = createParams();
            Object.assign(params.config, {
                getTitle: () => ({ resolveToString: () => 'Card' }),
                sceneProvider: [],
                sceneRows: 2,
                lightRows: 1,
                hueScreenStyle: {}
            });
            Object.assign(params.lightController, { getLights: () => [], hass: {} });
            return params;
        };
        const dialog = new HueDialog();
        const container = document.createElement('div');
        const renderDialog = () => {
            render(dialog['render'](), container);
            return container.querySelector('ha-dialog');
        };

        dialog.showDialog(createRenderParams());
        const first = renderDialog();
        expect(first).not.toBeNull();
        expect(renderDialog()).toBe(first);

        // directives of the replaced content must be torn down too (otherwise Lit keeps the whole content in memory)
        const scroller = first!.querySelector('.tile-scroller')!;
        const removeListener = jest.spyOn(scroller, 'removeEventListener');

        dialog.showDialog(createRenderParams());
        expect(renderDialog()).not.toBe(first);
        expect(container.querySelectorAll('ha-dialog')).toHaveLength(1);
        expect(removeListener).toHaveBeenCalledWith('wheel', expect.anything());

        createSwitch.mockRestore();
        createSlider.mockRestore();
    });
});

describe('HueDialog tile rows', () => {
    const renderRows = (count: number, maxRows: number) => {
        const container = document.createElement('div');
        const items = Array.from({ length: count }, (_, i) => i + 1);
        render(HueDialog['renderTileRows'](items, maxRows, i => `${i} `), container);
        return Array.from(container.querySelectorAll('.tiles')).map(r => r.textContent!.trim());
    };

    it('should fill the rows by columns', () => {
        expect(renderRows(5, 1)).toStrictEqual(['1 2 3 4 5']);
        expect(renderRows(5, 2)).toStrictEqual(['1 3 5', '2 4']);
        expect(renderRows(7, 3)).toStrictEqual(['1 4 7', '2 5', '3 6']);
    });

    it('should not render empty rows', () => {
        expect(renderRows(2, 3)).toStrictEqual(['1', '2']);
        expect(renderRows(0, 2)).toStrictEqual([]);
    });

    it('should leave space for all used rows of lights under the light detail', () => {
        const getSpace = (lightCount: number, lightRows: number) => {
            const dialog = new HueDialog();
            dialog['_ctrl'] = { getLights: () => new Array(lightCount).fill({}), unregisterOnPropertyChanged: jest.fn() } as never;
            dialog['_config'] = { lightRows } as never;
            return dialog['getLightsSpace']();
        };

        expect(getSpace(8, 1)).toBe(200);
        expect(getSpace(8, 2)).toBe(355);
        expect(getSpace(8, 3)).toBe(510);
        expect(getSpace(2, 3)).toBe(355);
        expect(getSpace(0, 3)).toBe(200);
    });
});
