import { HomeAssistant } from '../src/ha/types';
import { HueLikeLightCard } from '../src/hue-like-light-card';
import { GlobalLights } from '../src/core/global-lights';
import { ViewUtils } from '../src/core/view-utils';
import { Consts } from '../src/types/consts';
import { ThemeHelper } from '../src/types/theme-helper';
import { IHassWindow } from '../src/types/types-hass';
import { localize } from '../src/localize/localize';
import { hassMockup } from './mockup-hass-states';
import './mockup-ha-elements';

describe('Card', () => {
    it('creates card instance, config first', () => {
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test'
        });
        card.hass = hassMockup;
    });

    it('creates card instance, hass first', () => {
        const card = new HueLikeLightCard();
        card.hass = hassMockup;
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test'
        });
    });

    it('should create the controller only after hass is set', async () => {
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test',
            scenes: [] // no async config init
        });
        expect(card['_ctrl']).toBeUndefined();

        card.hass = hassMockup;
        await new Promise(resolve => setTimeout(resolve));
        expect(card['_ctrl']).toBeDefined();
    });

    it.each(['entities', 'areas', 'floors'])('should initialize the config only after the registries are loaded (%s)', async registry => {
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test',
            scenes: [] // no async config init
        });

        card.hass = { ...hassMockup, [registry]: null } as unknown as HomeAssistant;
        await new Promise(resolve => setTimeout(resolve));
        expect(card['_ctrl']).toBeUndefined();

        card.hass = { ...hassMockup, [registry]: {} } as unknown as HomeAssistant;
        await new Promise(resolve => setTimeout(resolve));
        expect(card['_ctrl']).toBeDefined();
    });

    it('works with style', () => {
        const s = '*{color:white}';
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test',
            style: '*{color:white}'
        });

        expect(card['_config']?.style).toBe(s);
    });

    it('works with card_mod/style', () => {
        const s = { style: '*{color:white}' };
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test',
            card_mod: s
        });

        expect(card['_config']?.card_mod).toBe(s);
    });

    it.each([true, false])('should show an error for a wrong entity until the entity appears (isVisible: %s)', async isVisible => {
        const hass = { ...hassMockup, themes: { default_theme: 'default', themes: {} }, config: { state: 'RUNNING' }, entities: {} } as unknown as HomeAssistant;
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entities: ['light.test', 'light.card_wrong'],
            isVisible,
            scenes: [] // no async config init
        });
        document.body.appendChild(card);
        card.hass = hass;
        await new Promise(resolve => setTimeout(resolve));

        expect(() => card.hass = { ...hass }).not.toThrow();
        await card.updateComplete;
        const alert = card.renderRoot.querySelector('ha-card.error-card > ha-alert') as HTMLElement & { title: string };
        expect(alert.title).toContain('light.card_wrong');
        expect(alert.title).not.toContain('light.test');
        expect(card.renderRoot.querySelector('ha-card:not(.error-card)')).toBeNull();

        card.hass = { ...hass, states: { ...hass.states, 'light.card_wrong': hass.states['light.test'] } };
        await card.updateComplete;
        expect(card.renderRoot.querySelector('ha-alert')).toBeNull();
        expect(card.renderRoot.querySelector('ha-card') != null).toBe(isVisible);

        card.remove();
    });

    it('should show a hidden card only in the preview of a HA dialog', async () => {
        for (const [hostName, isShown] of [['hui-view', false], ['hui-dialog-edit-card', true]] as const) {
            const card = new HueLikeLightCard();
            card.setConfig({ type: 'custom:' + Consts.CardElementName, entity: 'light.test', isVisible: false, scenes: [] });
            card.hass = { ...hassMockup, themes: { default_theme: 'default', themes: {} } } as unknown as HomeAssistant;
            const host = document.createElement(hostName);
            host.attachShadow({ mode: 'open' }).appendChild(card);
            document.body.appendChild(host);
            await card.updateComplete;

            expect(card.renderRoot.querySelector('ha-card.hidden-card') != null).toBe(isShown);
            expect(card.renderRoot.querySelector('.preview-caption')?.textContent).toBe(isShown ? localize(hassMockup, 'card.hiddenPreview') : undefined);
            host.remove();
        }
    });

    // an unhandled rejection fails the test
    it('should show an error of the asynchronous initialization', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

        const card = new HueLikeLightCard();
        card.hass = { ...hassMockup, themes: { default_theme: 'default', themes: {} }, callWS: () => Promise.resolve([]) } as unknown as HomeAssistant;
        card.setConfig({ type: 'custom:' + Consts.CardElementName, label: 'wrong' });
        document.body.appendChild(card);
        await new Promise(resolve => setTimeout(resolve, 10));

        expect(card.renderRoot.querySelector<HTMLElement>('ha-card.error-card > ha-alert')!.title).toContain('label \'wrong\'');
        expect(consoleError).toHaveBeenCalled();

        consoleError.mockRestore();
        card.remove();
    });

    it('should throw an error of a wrong config to HA', () => {
        const card = new HueLikeLightCard();
        expect(() => card.setConfig({ type: 'custom:' + Consts.CardElementName })).toThrow('needs to be set');
    });

    describe('theme', () => {
        const themes = { default_theme: 'default', themes: {} };
        const hass = { ...hassMockup, themes } as unknown as HomeAssistant;

        async function connectCard() {
            const card = new HueLikeLightCard();
            card.setConfig({
                type: 'custom:' + Consts.CardElementName,
                entity: 'light.test',
                scenes: [] // no async config init
            });
            card.hass = hass;
            document.body.appendChild(card);
            await card.updateComplete;
            return card;
        }

        afterEach(() => {
            document.body.innerHTML = '';
            jest.restoreAllMocks();
        });

        it('should be applied only when the themes change', async () => {
            const applyTheme = jest.spyOn(ThemeHelper, 'applyTheme');
            const card = await connectCard();
            const initialCalls = applyTheme.mock.calls.length;
            expect(initialCalls).toBeGreaterThan(0);

            card['onChangeHandler'](); // light controller
            await card.updateComplete;
            card.hass = { ...hass };
            await card.updateComplete;
            expect(applyTheme).toHaveBeenCalledTimes(initialCalls);

            card.hass = { ...hass, themes: { ...themes } } as unknown as HomeAssistant;
            await card.updateComplete;
            expect(applyTheme).toHaveBeenCalledTimes(initialCalls + 1);
        });

        it('should be applied when the config changes', async () => {
            const card = await connectCard();
            const applyTheme = jest.spyOn(ThemeHelper, 'applyTheme');

            card.setConfig({ type: 'custom:' + Consts.CardElementName, entity: 'light.test', scenes: [], theme: 'my-theme' });
            await card.updateComplete;

            expect(applyTheme).toHaveBeenLastCalledWith(card, themes, 'my-theme');
        });

        it.each([
            { name: 'changed', newThemes: { ...themes }, isDetected: false },
            { name: 'stayed the same', newThemes: themes, isDetected: true }
        ])('should detect the card background after a reconnect only when needed - themes $name', async ({ newThemes, isDetected }) => {
            const card = await connectCard();
            card['_offBackground'] = null; // offColor: theme-color
            card['updateStylesInner']();
            const detected = card.dataset.hueBgDetected;
            expect(detected).toBeDefined();

            card.remove();
            const detect = jest.spyOn(ThemeHelper, 'detectThemeCardBackground');
            card.hass = { ...hass, themes: newThemes } as unknown as HomeAssistant;
            await card.updateComplete;
            expect(detect).not.toHaveBeenCalled(); // no computed styles
            expect(card.dataset.hueBgDetected).toBe(isDetected ? detected : undefined);

            document.body.appendChild(card);
            expect(detect).toHaveBeenLastCalledWith(card, false);
            expect(card.dataset.hueBgDetected).toBe(detected);
        });

        it('should not read the theme shadow after a disconnect', async () => {
            const card = await connectCard();
            card['onChangeHandler']();
            expect(card['_themeShadowFrame']).not.toBeNull();

            card.remove();

            expect(card['_themeShadowFrame']).toBeNull();
        });

        it('should add the card shadow of the theme, also when it is set later', async () => {
            let themeShadow = '';
            jest.spyOn(window, 'getComputedStyle').mockImplementation(() => ({ getPropertyValue: () => themeShadow }) as unknown as CSSStyleDeclaration);
            const addThemeShadow = jest.spyOn(ViewUtils, 'addThemeShadow').mockImplementation(shadow => shadow);
            const card = await connectCard();
            const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
            await nextFrame();
            expect(addThemeShadow).toHaveBeenLastCalledWith(expect.anything(), '');

            themeShadow = '0 0 5px red';
            card['onChangeHandler']();
            await nextFrame();
            expect(addThemeShadow).toHaveBeenLastCalledWith(expect.anything(), '0 0 5px red');
        });
    });

    it('should not register listeners while disconnected', async () => {
        const hass = { ...hassMockup, themes: { default_theme: 'default', themes: {} } } as unknown as HomeAssistant;
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test',
            scenes: [] // no async config init
        });
        card.hass = hass;

        document.body.appendChild(card);
        await card.updateComplete;

        const ctrl = card['_ctrl']!;
        const registerSpy = jest.spyOn(ctrl, 'registerOnPropertyChanged');

        card.remove();
        card.hass = { ...hass };
        await card.updateComplete;

        expect(registerSpy).not.toHaveBeenCalled();
        expect(card['_ctrlListenerRegistered']).toBe(false);

        // reconnected card registers again
        document.body.appendChild(card);
        await card.updateComplete;

        expect(registerSpy).toHaveBeenCalledTimes(1);

        card.remove();
    });

    it('should do nothing on update without config or hass', async () => {
        const card = new HueLikeLightCard();
        const setupSpy = jest.spyOn(card as unknown as { setupListeners: () => void }, 'setupListeners');
        const stylesSpy = jest.spyOn(card as unknown as { updateStylesInner: () => void }, 'updateStylesInner');

        document.body.appendChild(card);
        await card.updateComplete;
        setupSpy.mockClear();
        stylesSpy.mockClear();

        // hass only
        card.hass = hassMockup;
        await card.updateComplete;

        expect(setupSpy).not.toHaveBeenCalled();
        expect(stylesSpy).not.toHaveBeenCalled();

        // config only
        const configOnly = new HueLikeLightCard();
        const configOnlySetupSpy = jest.spyOn(configOnly as unknown as { setupListeners: () => void }, 'setupListeners');
        const configOnlyStylesSpy = jest.spyOn(configOnly as unknown as { updateStylesInner: () => void }, 'updateStylesInner');
        document.body.appendChild(configOnly);
        await configOnly.updateComplete;
        configOnlySetupSpy.mockClear();
        configOnlyStylesSpy.mockClear();

        configOnly.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test',
            scenes: []
        });
        await configOnly.updateComplete;

        expect(configOnlySetupSpy).not.toHaveBeenCalled();
        expect(configOnlyStylesSpy).not.toHaveBeenCalled();

        card.remove();
        configOnly.remove();
    });

    it('should not append a probe ha-card to the document body (#424)', async () => {
        const hass = { ...hassMockup, themes: { default_theme: 'default', themes: {} } } as unknown as HomeAssistant;
        const appendSpy = jest.spyOn(document.body, 'appendChild');
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test',
            hueStyle: { borders: false },
            scenes: [] // no async config init
        });
        card.hass = hass;

        document.body.appendChild(card);
        await card.updateComplete;
        // changed themes force a style refresh
        card.hass = { ...hass, themes: { ...hass.themes } };
        await card.updateComplete;

        expect(appendSpy.mock.calls.map(c => (c[0] as Element).localName)).not.toContain('ha-card');

        appendSpy.mockRestore();
        card.remove();
    });

    it('should set the light color variables only while the light is on (#423)', async () => {
        const hass = { ...hassMockup, themes: { default_theme: 'default', themes: {} } } as unknown as HomeAssistant;
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test',
            scenes: [] // no async config init
        });
        const setLightState = async (state: string) => {
            card.hass = {
                ...hass,
                states: { ...hass.states, 'light.test': { ...hass.states['light.test'], state } }
            } as HomeAssistant;
            await card.updateComplete;
        };
        document.body.appendChild(card);

        await setLightState('on');
        expect(card.style.getPropertyValue('--hue-light-color')).toBe('rgb(112,255,66)');
        expect(card.style.getPropertyValue('--hue-light-gradient')).toBe(card.style.getPropertyValue('--hue-default-background'));

        await setLightState('off');
        expect(card.style.getPropertyValue('--hue-light-color')).toBe('');
        expect(card.style.getPropertyValue('--hue-light-gradient')).toBe('');

        card.remove();
    });

    it('should use the Hue look of the switch and slider only with the hueStyle controls on', async () => {
        const hass = { ...hassMockup, themes: { default_theme: 'default', themes: {} } } as unknown as HomeAssistant;
        const card = new HueLikeLightCard();
        const setHueStyle = async (hueStyle: boolean) => {
            card.setConfig({
                type: 'custom:' + Consts.CardElementName,
                entity: 'light.test',
                hueStyle,
                scenes: [] // no async config init
            });
            await card.updateComplete;
        };
        card.hass = hass;
        document.body.appendChild(card);
        const hasHueControls = () => card.renderRoot.querySelector('ha-card')!.classList.contains(ViewUtils.HueControlsClass);

        await setHueStyle(true);
        expect(hasHueControls()).toBe(true);

        await setHueStyle(false);
        expect(hasHueControls()).toBe(false);

        card.remove();
    });

    it.each([true, false])('should show the infoEntity and open its more-info on click (showSwitch: %s)', async showSwitch => {
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test',
            infoEntity: 'sensor.other_sens',
            showSwitch,
            scenes: [] // no async config init
        });
        card.hass = { ...hassMockup, themes: { default_theme: 'default', themes: {} } } as unknown as HomeAssistant;
        document.body.appendChild(card);
        await card.updateComplete;
        const moreInfo = jest.fn();
        card.addEventListener('hass-more-info', ev => moreInfo((ev as CustomEvent).detail), { once: true });

        const info = card.renderRoot.querySelector<HTMLElement>('.info-entity')!;
        expect(info.textContent).toBe('On');
        expect(card.renderRoot.querySelector('ha-switch') != null).toBe(showSwitch);
        info.click();
        expect(moreInfo).toHaveBeenCalledWith({ entityId: 'sensor.other_sens' });

        card.remove();
    });

    it('should move listener to the new controller when config is set again', async () => {
        const hass = {
            ...hassMockup,
            states: { ...hassMockup.states, 'light.test_other': hassMockup.states['light.test'] },
            themes: { default_theme: 'default', themes: {} }
        } as unknown as HomeAssistant;
        const card = new HueLikeLightCard();
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test',
            scenes: [] // no async config init
        });
        card.hass = hass;

        document.body.appendChild(card);
        await card.updateComplete;

        const elementId = card['_elementId'];
        const hasCardCallback = (entityId: string) =>
            elementId in GlobalLights.getLightContainer(entityId, hass)['_propertyChangedCallbacks'];

        expect(hasCardCallback('light.test')).toBe(true);

        // e.g. card editor preview while editing YAML
        card.setConfig({
            type: 'custom:' + Consts.CardElementName,
            entity: 'light.test_other',
            scenes: []
        });
        await card.updateComplete;

        expect(hasCardCallback('light.test_other')).toBe(true);
        expect(hasCardCallback('light.test')).toBe(false);

        card.remove();
        expect(hasCardCallback('light.test_other')).toBe(false);
    });

    describe('API registration', () => {
        // HA registers its listener before the first card
        let isEditMode = false;
        const onPopState = () => isEditMode && history.replaceState(null, '', location.pathname);
        beforeAll(() => window.addEventListener('popstate', onPopState));
        afterAll(() => window.removeEventListener('popstate', onPopState));

        const createCard = () => {
            const card = new HueLikeLightCard();
            card.setConfig({
                type: 'custom:' + Consts.CardElementName,
                entity: 'light.test',
                apiId: 'room',
                scenes: [] // no async config init
            });
            card.hass = { ...hassMockup, themes: { default_theme: 'default', themes: {} } } as unknown as HomeAssistant;
            return card;
        };

        /** Adds the card to the page inside of nested elements with shadow DOM. */
        const connectInside = (card: HTMLElement, ...hostNames: string[]) => {
            const hosts = hostNames.map(name => document.createElement(name));
            hosts.reduce<Node>((parent, host) => parent.appendChild(host).attachShadow({ mode: 'open' }), document.body).appendChild(card);
            return hosts[0];
        };

        const getApi = () => (window as IHassWindow)[Consts.ApiProviderName]?.['room_openHueScreen'];

        it.each([
            [['hui-dialog-edit-card']],
            [['hui-dialog-edit-card', 'hui-vertical-stack-card']],
            [['hui-dialog-create-card', 'hui-card-picker']]
        ])('should leave the API to the card on the dashboard (preview in %j)', async hostNames => {
            const card = createCard();
            const dashboard = connectInside(card, 'hui-view');
            await card.updateComplete;
            const api = getApi();
            expect(api).toBeDefined();

            const preview = createCard();
            const dialog = connectInside(preview, ...hostNames);
            await expect(preview.updateComplete).resolves.toBe(true);
            expect(preview['_apiUnregister']).toBeUndefined();

            dialog.remove();
            expect(getApi()).toBe(api);

            dashboard.remove();
            expect(getApi()).toBeUndefined();
        });

        it('should use the first card with the same ID and then the next one', async () => {
            const consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
            const cards = [createCard(), createCard(), createCard()];
            const opened = cards.map(card => {
                const openHueScreen = jest.fn();
                card.api = () => ({ openHueScreen });
                document.body.appendChild(card);
                return openHueScreen;
            });
            await Promise.all(cards.map(card => card.updateComplete));
            expect(consoleWarn).toHaveBeenCalledTimes(2);

            getApi()!();
            expect(opened.map(o => o.mock.calls.length)).toEqual([1, 0, 0]);

            cards[1].remove();
            getApi()!();
            expect(opened.map(o => o.mock.calls.length)).toEqual([2, 0, 0]);

            cards[0].remove();
            getApi()!();
            expect(opened.map(o => o.mock.calls.length)).toEqual([2, 0, 1]);

            cards[2].remove();
            expect(getApi()).toBeUndefined();
            consoleWarn.mockRestore();
        });

        it('should be called by the URL also when HA removes the hash in the edit mode', async () => {
            const card = createCard();
            const openHueScreen = jest.fn();
            card.api = () => ({ openHueScreen });
            document.body.appendChild(card);
            await card.updateComplete;

            isEditMode = true;
            location.hash = `#${Consts.ApiProviderName}:room_openHueScreen`;
            window.dispatchEvent(new PopStateEvent('popstate'));
            await new Promise(resolve => setTimeout(resolve, 20));

            expect(openHueScreen).toHaveBeenCalledTimes(1);
            expect(location.hash).toBe('');
            isEditMode = false;
            card.remove();
        });

        it('should register a card in the edited dashboard and in a popup', async () => {
            for (const hostName of ['hui-view', 'browser-mod-popup']) {
                const card = createCard();
                Object.assign(card, { preview: true, editMode: true });
                const host = connectInside(card, hostName);
                await card.updateComplete;

                expect(getApi()).toBeDefined();
                host.remove();
            }
        });
    });
});
