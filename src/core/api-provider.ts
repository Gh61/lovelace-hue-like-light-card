import { HueLikeLightCard } from '../hue-like-light-card';
import { Consts } from '../types/consts';
import { Action } from '../types/functions';
import { CreateApiMethodName, IApiWrapper } from '../types/types-api';
import { IHassWindow } from '../types/types-hass';
import { ConsoleLogger } from './console-logger';
import { LocationStateTracker } from './location-state-tracker';

const log = new ConsoleLogger('HueApiProvider');

/**
 * Class providing public API for lovelace environment.
 * Due to this class, card dialogs can be opened from another cards.
 * When activated, Router object will be published into the window object and ApiProvider will be listening for URL changes,
 * prefixed with '#' + Consts.ApiProviderName +  ':'.
 */
export class HueApiProvider {
    /** Cards on the page by their ID - the API uses the first one, the others replace it when it is removed. */
    private static readonly _registeredCards: Record<string, HueLikeLightCard[] | undefined> = {};
    private static readonly _wrapper: IApiWrapper = {
        version: Consts.Version + (Consts.Dev ? ' TEST' : '')
    };

    /**
     * Will register given card under given API id.
     * @param apiId Id of the card, to identify it in the API
     * @param card The card instance itself
     * @returns Action to unregister the card.
     */
    public static registerCard(apiId: string, card: HueLikeLightCard) : Action {
        const cards = HueApiProvider._registeredCards[apiId] ?? [];
        if (cards.length) {
            log.warn(`There are more cards with ID '${apiId}', the API uses the first one.`);
        }

        HueApiProvider._registeredCards[apiId] = [...cards, card];
        HueApiProvider.registerRouterMethods(apiId);

        log.debug(`Registered '${apiId}'`);
        HueApiProvider.publishWrapper();

        return () => HueApiProvider.unregisterCard(apiId, card);
    }

    /**
     * @returns number of cards on the page registered under given API id.
     */
    public static getCardCount(apiId: string): number {
        return HueApiProvider._registeredCards[apiId]?.length ?? 0;
    }

    private static unregisterCard(apiId: string, card: HueLikeLightCard) {
        const cards = HueApiProvider._registeredCards[apiId]?.filter(c => c !== card);
        if (cards?.length) {
            HueApiProvider._registeredCards[apiId] = cards;
        }
        else {
            delete HueApiProvider._registeredCards[apiId];
            HueApiProvider.unregisterRouterMethods(apiId);
        }

        log.debug(`Unregistered '${apiId}'`);
    }

    /* Monitoring hash */
    private static _lastHash = '';

    private static onLocationChanged() {
        if (location.hash === HueApiProvider._lastHash)
            return;

        // first save the new value, then call the handler
        HueApiProvider._lastHash = location.hash;
        HueApiProvider.onHashChanged(location.hash);
    }

    private static onHashChanged(hash: string, retry = 0) {
        // we only react to '#hue_card:' prefixed hash
        if (hash.indexOf('#' + Consts.ApiProviderName + ':') !== 0)
            return;

        const methodName = hash.substring(Consts.ApiProviderName.length + 2);
        const method = HueApiProvider._wrapper[methodName];
        if (typeof method === 'function') {
            log.debug('Hash - Calling API function ' + methodName);

            // call the method 'async', because some other events can be running, rendering must not be completely alright
            setTimeout(() => {
                method();
            }, 10);

            // API method called, clean the history hash
            if (location.hash === hash) {
                // if not changed in the meantime
                //location.hash = '';
                history.replaceState(history.state, '', location.pathname + location.search);
            }
        }
        else {
            // retry logic for when all cards are not registered
            if (retry < 5) {
                setTimeout(() => HueApiProvider.onHashChanged(hash, retry + 1), 50);
            }
            else {
                log.error(`API function named ${methodName} was NOT found on API object window.${Consts.ApiProviderName}`);
            }
        }
    }

    /**
     * Will publish router to the window object, if needed.
     */
    private static publishWrapper() {
        const w = window as IHassWindow;
        const router = w[Consts.ApiProviderName];
        if (!router) {
            w[Consts.ApiProviderName] = HueApiProvider._wrapper;
            log.debug('Wrapper published to window.' + Consts.ApiProviderName);

            // Source for another solutions, if needed:
            // https://stackoverflow.com/questions/3522090/event-when-window-location-href-changes
            LocationStateTracker.overrideHistory();
            window.addEventListener('navigate', HueApiProvider.onLocationChanged);
            window.addEventListener('load', HueApiProvider.onLocationChanged);
            window.addEventListener('hashchange', HueApiProvider.onLocationChanged);
            window.addEventListener('popstate', HueApiProvider.onLocationChanged);
            window.addEventListener('pushstate', HueApiProvider.onLocationChanged);
            // in the edit mode, the popstate listener of HA is called first and removes `edit=1` from the URL together with the hash
            // (hui-root.ts, _handleUrlChanged, HA 2026.12.3)
            window.addEventListener('beforereplacestate', HueApiProvider.onLocationChanged);
            window.addEventListener('replacestate', HueApiProvider.onLocationChanged);
            log.debug('Registered for hash changes');

            HueApiProvider.onLocationChanged(); // initial read
        }
    }

    private static registerRouterMethods(apiId: string) {
        HueApiProvider._wrapper[CreateApiMethodName(apiId, '_openHueScreen')] = () => HueApiProvider.openHueScreen(apiId);
    }

    private static unregisterRouterMethods(apiId: string) {
        delete HueApiProvider._wrapper[CreateApiMethodName(apiId, '_openHueScreen')];
    }

    private static openHueScreen(apiId: string) {
        const card = HueApiProvider._registeredCards[apiId]?.[0];
        if (!card) {
            throw new Error(`[HueApiProvider] Card with API ID ${apiId} not found`);
        }

        card.api().openHueScreen();
    }
}