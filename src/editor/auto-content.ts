import { AreaLightController } from '../core/area-light-controller';
import { HomeAssistant } from '../ha/types';
import { HueLikeLightCardConfig } from '../types/config';
import { Action } from '../types/functions';
import { HueLikeLightCardConfigInterface } from '../types/types-config';
import { CardOption, EditorConfig } from './editor-config';

/** Options that decide which lights the card has. */
const LightOptions: CardOption[] = ['entity', 'entities', 'area', 'floor', 'label', 'groupEntity', 'expandGroups'];

/**
 * Title, description and icon that the card has when they are not set. They come from the same classes as in the card itself.
 */
export class AutoContent {
    private _key = '';
    private _hass?: HomeAssistant;
    private _config?: HueLikeLightCardConfig;
    private _ctrl?: AreaLightController;

    /**
     * @param _onLoaded Called when the content for other lights is known.
     */
    public constructor(private readonly _onLoaded: Action) { }

    public get title(): string | undefined {
        return this._ctrl && this._config?.getTitle(this._ctrl).resolveToString(this._hass!);
    }

    public get description(): string | undefined {
        return this._ctrl?.getDescription(undefined).resolveToString(this._hass!);
    }

    public get icon(): string | undefined {
        return this._ctrl && (this._config?.icon || this._ctrl.getIcon());
    }

    /**
     * Updates the content by the new state, for other lights it is loaded again.
     */
    public update(hass: HomeAssistant, config: EditorConfig): void {
        this._hass = hass;
        if (this._ctrl) {
            this._ctrl.hass = hass;
        }

        const lights = Object.fromEntries(LightOptions.map(option => [option, config.get(option)]));
        const key = JSON.stringify(lights);
        if (key !== this._key) {
            this._key = key;
            this._ctrl = undefined;
            this.load(hass, lights, key);
        }
    }

    private async load(hass: HomeAssistant, lights: HueLikeLightCardConfigInterface, key: string): Promise<void> {
        try {
            const config = new HueLikeLightCardConfig({ ...lights, scenes: [] }); // the scenes are not needed
            await config.init(hass);
            if (key !== this._key)
                return;

            const ctrl = new AreaLightController(hass, config.getEntities().getIdList(), config.getDefaultColor(), config.groupEntity, config.getOriginalEntityIds());
            ctrl.hass = this._hass!;
            this._config = config;
            this._ctrl = ctrl;
        }
        catch {
            // no or wrong lights - the card itself reports the error
            return;
        }
        this._onLoaded();
    }
}
