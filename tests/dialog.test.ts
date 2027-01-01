import { render } from 'lit';
import { HueDialog, HueDialogParams } from '../src/controls/dialog';
import { ILightContainer } from '../src/types/types-interface';
import { ColorExtended } from '../src/core/colors/color-extended';
import { ViewUtils } from '../src/core/view-utils';
import './mockup-ha-elements';

/**
 * The rules of the history levels are in `dialog-history.test.ts`, here is how the dialog reacts to them.
 */
describe('HueDialog.closeDialog', () => {
    const createDialog = () => {
        const dialog = new HueDialog();
        const unregister = jest.fn();
        const closed = jest.fn();
        dialog['_open'] = true;
        dialog['_ctrl'] = { unregisterOnPropertyChanged: unregister } as never;
        dialog['_selectedLights'].push({} as ILightContainer);
        dialog.addEventListener('dialog-closed', closed, { once: true });
        return { dialog, unregister, closed };
    };

    it('should hide only the light detail when navigated back to the root level', () => {
        const { dialog, unregister, closed } = createDialog();

        expect(dialog.closeDialog({ dialogData: {} })).toBe(false);

        expect(dialog['_selectedLights']).toHaveLength(0);
        expect(dialog['_open']).toBe(true);
        expect(unregister).not.toHaveBeenCalled();
        expect(closed).not.toHaveBeenCalled();
    });

    it('should release everything and tell HA when closed for good', () => {
        const { dialog, unregister, closed } = createDialog();
        window.history.replaceState(null, '');

        expect(dialog.closeDialog()).toBe(true);

        expect(dialog['_selectedLights']).toHaveLength(0);
        expect(dialog['_open']).toBe(false);
        expect(unregister).toHaveBeenCalledTimes(1);
        expect(closed).toHaveBeenCalledTimes(1);
        expect(closed.mock.calls[0][0].detail.dialog).toBe(HueDialog.ElementName);
    });
});

/**
 * HA keeps one dialog element for all cards - nothing of the previous card may stay in the next show.
 */
describe('HueDialog.showDialog', () => {
    const createParams = () => {
        const registered = new Set<string>();
        const params = {
            config: { getEntities: () => ({}), liveUpdate: true, scenesLoaded: Promise.resolve(), ensurePresetsLoaded: () => Promise.resolve() },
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

    it('should wait with the styles for the first render when a light changes before it', () => {
        const dialog = new HueDialog();
        dialog.showDialog(createParams().params);
        const requestUpdate = jest.spyOn(dialog, 'requestUpdate');

        // an error would go to the hass setter of all cards with the light
        expect(() => dialog['onChangeHandler']()).not.toThrow();
        expect(requestUpdate).toHaveBeenCalledTimes(1);
    });

    it('should apply the theme again only when the themes change', () => {
        const dialog = new HueDialog();
        const { params } = createParams();
        const hass = { themes: {} };
        Object.assign(params.lightController, { hass });
        dialog.showDialog(params);
        dialog.hasUpdated = true;
        dialog['_appliedThemes'] = hass.themes as never;
        const updateStyles = jest.spyOn(dialog as unknown as { updateStylesInner: (withTheme: boolean) => void }, 'updateStylesInner').mockImplementation(() => undefined);

        dialog['onChangeHandler'](); // light change
        expect(updateStyles).toHaveBeenLastCalledWith(false);

        hass.themes = {}; // e.g. dark mode
        dialog['onChangeHandler']();
        expect(updateStyles).toHaveBeenLastCalledWith(true);
    });

    it.each([
        ['#171717', 'rgb(170,170,170)'],
        ['#795548', 'rgb(255,255,255)'],
        ['#ffffff', 'rgba(0,0,0,0.7)']
    ])('should use a readable text color on the background %s', (bgColor, textColor) => {
        const dialog = new HueDialog();
        const { params } = createParams();
        Object.assign(params.config, {
            hueScreenStyle: { colors: true },
            getHueScreenBgColor: () => new ColorExtended(bgColor),
            getDialogOffColor: () => new ColorExtended('#363636')
        });
        Object.assign(params.lightController, { hass: { themes: null } });
        dialog.showDialog(params);
        Object.defineProperty(dialog, 'renderRoot', { value: document.createElement('div') });
        const setProperty = jest.spyOn(dialog.style, 'setProperty');

        // only the styles of the content, there is no heading
        expect(() => dialog['updateStylesInner'](true)).toThrow('heading');

        expect(setProperty).toHaveBeenCalledWith('--primary-text-color', textColor);
        expect(setProperty).toHaveBeenCalledWith('--secondary-text-color', `color-mix(in srgb, ${textColor} 80%, transparent)`);
    });

    it.each(['scenesLoaded', 'ensurePresetsLoaded'])('should update when the scenes or presets are loaded after it was shown (%s)', async name => {
        const dialog = new HueDialog();
        const { params } = createParams();
        let loaded: () => void = () => undefined;
        const loading = new Promise<void>(resolve => loaded = resolve);
        Object.assign(params.config, { [name]: name === 'scenesLoaded' ? loading : () => loading });
        dialog.showDialog(params);
        await Promise.resolve(); // the other one is loaded at once
        const requestUpdate = jest.spyOn(dialog, 'requestUpdate');

        loaded();
        await loading;

        expect(requestUpdate).toHaveBeenCalledTimes(1);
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
        const back = jest.spyOn(window.history, 'back').mockImplementation(() => undefined);
        const closeByUser = (historyState: unknown) => {
            const dialog = new HueDialog();
            dialog.showDialog(createParams().params);
            const closed = jest.fn();
            dialog.addEventListener('dialog-closed', closed, { once: true });
            window.history.replaceState(historyState, '');
            const current = document.body.appendChild(document.createElement('div'));
            current.addEventListener('closed', ev => dialog['onDialogClosed'](ev));

            current.dispatchEvent(new Event('closed'));
            current.remove();

            expect(dialog['_open']).toBe(false);
            return closed;
        };

        // inner entries (also marked by a stacked dialog) - unwinds the history first
        expect(closeByUser({ dialogData: { lightDetail: true }, opensDialog: true })).not.toHaveBeenCalled();
        expect(back).toHaveBeenCalledTimes(1);

        // no inner entries
        expect(closeByUser({ dialog: HueDialog.ElementName })).toHaveBeenCalledTimes(1);
        expect(back).toHaveBeenCalledTimes(1);

        window.history.replaceState(null, '');
        back.mockRestore();
    });

    it('should stop the slider session of the previous card', () => {
        const dialog = new HueDialog();
        dialog.showDialog(createParams().params);
        const stop = jest.spyOn(dialog['_sliderSession']!, 'stop');

        dialog.showDialog(createParams().params);

        expect(stop).toHaveBeenCalled();
    });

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

    it('should show the infoEntity in the heading and open its more-info on click', () => {
        const createSwitch = jest.spyOn(ViewUtils, 'createSwitch').mockReturnValue('' as never);
        const createSlider = jest.spyOn(ViewUtils, 'createSlider').mockReturnValue('' as never);
        const params = createRenderParams();
        const showMoreInfo = jest.fn();
        Object.assign(params.config, { infoEntity: 'sensor.power' });
        Object.assign(params.lightController, { hass: { states: { 'sensor.power': { state: '35' } }, formatEntityState: () => '35 W' } });
        Object.assign(params.actionHandler, { showMoreInfo });
        const dialog = new HueDialog();
        const container = document.createElement('div');

        dialog.showDialog(params);
        render(dialog['render'](), container);
        const info = container.querySelector<HTMLElement>('.hue-heading .info-entity')!;
        expect(info.textContent).toBe('35 W');
        info.click();
        expect(showMoreInfo).toHaveBeenCalledWith('sensor.power');

        createSwitch.mockRestore();
        createSlider.mockRestore();
    });

    it('should render new child elements for every show, but keep them while shown', () => {
        const createSwitch = jest.spyOn(ViewUtils, 'createSwitch').mockReturnValue('' as never);
        const createSlider = jest.spyOn(ViewUtils, 'createSlider').mockReturnValue('' as never);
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

    /** Fits the light rows for a dialog of the given height, returns the space left under the detail. */
    const fitRows = (dialogHeight: number, lightCount: number, lightRows: number, scrollbarHeight = 0) => {
        const dialog = new HueDialog();
        const root = document.createElement('div');
        root.innerHTML = "<div class='light-tiles'></div>";
        Object.defineProperty(root.firstChild, 'offsetHeight', { value: 163 + scrollbarHeight });
        Object.defineProperty(root.firstChild, 'clientHeight', { value: 163 });
        const detail = document.createElement('div');
        const getSpace = () => Number(/100% - (\d+)px/.exec(detail.style.height)![1]);
        // jsdom has no layout and drops calc() with nested functions
        Object.defineProperty(detail, 'style', { value: { height: '', removeProperty: jest.fn() } });
        Object.defineProperty(detail, 'clientHeight', { get: () => Math.max(dialogHeight - getSpace(), 0) });
        Object.defineProperty(dialog, 'shadowRoot', { value: root });
        dialog['_ctrl'] = { getLights: () => new Array(lightCount).fill({}), unregisterOnPropertyChanged: jest.fn() } as never;
        dialog['_config'] = { lightRows } as never;
        dialog['_lightDetailElement'] = detail as never;

        dialog['fitLightRows']();

        const tiles = root.querySelector('.light-tiles')!;
        return { dialog, tiles, space: getSpace(), singleRow: tiles.classList.contains('single-row') };
    };

    it('should leave space for all used rows of lights under the light detail', () => {
        expect(fitRows(844, 8, 1)).toMatchObject({ space: 185, singleRow: false });
        expect(fitRows(844, 8, 2)).toMatchObject({ space: 340, singleRow: false });
        expect(fitRows(844, 8, 3)).toMatchObject({ space: 495, singleRow: false });
        expect(fitRows(844, 2, 3)).toMatchObject({ space: 340, singleRow: false });
    });

    it('should leave space also for the scrollbar of the lights', () => {
        expect(fitRows(844, 8, 1, 15)).toMatchObject({ space: 200, singleRow: false });
        expect(fitRows(844, 8, 2, 15)).toMatchObject({ space: 355, singleRow: false });
        expect(fitRows(745, 8, 3, 15)).toMatchObject({ space: 200, singleRow: true });
    });

    it('should show the lights in a single row when there is not enough space for the light detail', () => {
        expect(fitRows(745, 8, 3)).toMatchObject({ space: 495, singleRow: false }); // 250px left
        expect(fitRows(744, 8, 3)).toMatchObject({ space: 185, singleRow: true });
        expect(fitRows(390, 8, 2)).toMatchObject({ space: 185, singleRow: true });
        expect(fitRows(390, 8, 1)).toMatchObject({ space: 185, singleRow: false });
    });

    it('should fit the rows only when the light detail opens, not when another light is selected', () => {
        const pushState = jest.spyOn(window.history, 'pushState').mockImplementation(() => undefined);
        const { dialog } = fitRows(844, 8, 2);
        dialog['_lightDetailElement'] = null;
        const fit = jest.spyOn(dialog as never, 'fitLightRows');
        const scroller = document.createElement('div');
        scroller.className = 'tile-scroller';
        const select = () => dialog['onLightSelected'](new CustomEvent('selected-change', {
            detail: { isSelected: true, lightContainer: {}, tileElement: scroller.appendChild(document.createElement('div')) }
        }) as never);

        select();
        select();

        expect(fit).toHaveBeenCalledTimes(1);
        pushState.mockRestore();
    });

    it.each([
        { direction: 'down to the lights', position: 'static', top: 500 },
        { direction: 'up on small screens, where the lights are at the bottom of the unscrolled content', position: 'absolute', top: 0 }
    ])('should scroll the content $direction', ({ position, top }) => {
        const { dialog, tiles } = fitRows(844, 8, 2);
        document.body.appendChild(tiles.parentElement!);
        (tiles as HTMLElement).style.position = position;
        dialog['_selectedLights'].push({} as ILightContainer);
        const scrollTo = jest.fn();

        dialog['scrollToLights']({ scrollHeight: 500, scrollTo } as never);

        expect(scrollTo).toHaveBeenCalledWith({ top, behavior: 'smooth' });
        tiles.parentElement!.remove();
    });

    it('should return the rows when the light detail is closed', () => {
        const { dialog, tiles } = fitRows(390, 8, 2);
        dialog['_lightDetailElement'] = null;

        dialog['hideLightDetailInternal']();

        expect(tiles.classList.contains('single-row')).toBe(false);
    });
});
