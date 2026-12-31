import { IHassTextTemplate, ILightContainer } from './types-interface';
import { Consts } from './consts';
import { Color } from '../core/colors/color';
import { ColorResolver } from '../core/colors/color-resolvers';
import { caseInsensitiveStringCompare } from '../ha/common/string/compare';
import { HomeAssistant } from '../ha/types';
import { ensureEntityDomain, isEntityNotFound, removeDuplicates, tryParseEnum } from './extensions';
import { ColorExtended } from '../core/colors/color-extended';
import { HassTextTemplate } from '../core/hass-text-template';
import { HueLikeLightCardEntityConfigInterface, HueLikeLightCardConfigInterface, KnownIconSize, SceneConfig, SceneOrder, SceneProvider, SliderType } from './types-config';
import { CardActions } from './card-actions';
import { HueStyle } from './hue-style';
import { HassSearchLightsResult, HassWsClient } from '../core/hass-ws-client';
import { LightingData, PresetConfig, PresetTargets } from './types-hue-preset';
import { MaybeArray } from './types-helpers';
import { Action2, Func2 } from './functions';
import { ConsoleLogger } from '../core/console-logger';
import { LightGroups } from '../core/light-groups';

const log = new ConsoleLogger('HueConfig');

declare type EntityRelations = {
    entityId: string;
    area: string | null;
    areaScenes: string[];
};

declare type LightGroupType = 'floor' | 'area' | 'label';

export class HueLikeLightCardEntityConfig implements HueLikeLightCardEntityConfigInterface {
    protected _title?: string;
    protected _icon?: string;

    public constructor(plainConfigOrEntityId: HueLikeLightCardEntityConfigInterface | string) {
        if (typeof plainConfigOrEntityId === 'string') {
            this.entity = plainConfigOrEntityId;
        }
        else {
            this.entity = plainConfigOrEntityId.entity!;
            this._title = plainConfigOrEntityId.title;
            this._icon = plainConfigOrEntityId.icon;
        }
    }

    public readonly entity: string;
    public get title() {
        return this._title;
    }
    public get icon() {
        return this._icon;
    };

    /**
     * @returns Title from config or from passed container.
     */
    public getTitle(lightContainer: ILightContainer): IHassTextTemplate {
        return !!this.title
            ? new HassTextTemplate(this.title)
            : lightContainer.getTitle();
    }
}

export class HueLikeLightCardEntityConfigCollection {
    private readonly _entityMap: Record<string, HueLikeLightCardEntityConfig>;
    private readonly _entityList: string[]; // to keep the order of entities

    public constructor (entityConfigs: HueLikeLightCardEntityConfig[]) {
        this._entityMap = {};
        this._entityList = [];

        entityConfigs.forEach(c => {
            // inserting only the first occurence into the map
            if (!this._entityMap[c.entity]) {
                this._entityMap[c.entity] = c;
                this._entityList.push(c.entity);
            }
        });
    }

    public getConfig(entityId: string): HueLikeLightCardEntityConfig {
        return this._entityMap[entityId];
    }

    public getIdList(): string[] {
        return this._entityList.map(e => e); // map is creating new array
    }

    public get length() {
        return this._entityList.length;
    }
}

export class HueLikeLightCardConfig extends HueLikeLightCardEntityConfig implements HueLikeLightCardConfigInterface {
    private _scenes: SceneConfig[] | null;
    private _presets: PresetConfig[] = [];

    public constructor(plainConfig: HueLikeLightCardConfigInterface) {
        super(plainConfig);

        // check if we potentialy have at least one entity
        if (!plainConfig.entity && (!plainConfig.entities || !plainConfig.entities.length) && !plainConfig.floor && !plainConfig.area && !plainConfig.label) {
            throw new Error('At least one of "entity", "entities", "floor", "area" or "label" needs to be set.');
        }

        this.entities = plainConfig.entities;
        this.floor = plainConfig.floor;
        this.area = plainConfig.area;
        this.label = plainConfig.label;
        this.groupEntity = plainConfig.groupEntity;
        this.expandGroups = HueLikeLightCardConfig.getBoolean(plainConfig.expandGroups, false);

        this.validateEntities();

        this.description = plainConfig.description;
        this.iconSize = HueLikeLightCardConfig.getIconSize(plainConfig.iconSize);
        this.showSwitch = HueLikeLightCardConfig.getBoolean(plainConfig.showSwitch, true);
        this.switchOnScene = plainConfig.switchOnScene;
        this.infoEntity = plainConfig.infoEntity;
        this.slider = HueLikeLightCardConfig.getSliderType(plainConfig.slider);
        this._scenes = HueLikeLightCardConfig.getScenesArray(plainConfig.scenes);
        this.sceneOrder = HueLikeLightCardConfig.getSceneOrder(plainConfig.sceneOrder);
        this.sceneProvider = HueLikeLightCardConfig.getSceneProviders(plainConfig.sceneProvider);
        this.sceneRows = HueLikeLightCardConfig.getTileRows(plainConfig.sceneRows, Consts.DefaultSceneRows, 'sceneRows');
        this.lightRows = HueLikeLightCardConfig.getTileRows(plainConfig.lightRows, Consts.DefaultLightRows, 'lightRows');
        this.actions = new CardActions(plainConfig);
        this.allowZero = HueLikeLightCardConfig.getBoolean(plainConfig.allowZero, false);
        this.liveUpdate = HueLikeLightCardConfig.getBoolean(plainConfig.liveUpdate, true);
        this.theme = plainConfig.theme || Consts.ThemeDefault;
        this.defaultColor = plainConfig.defaultColor || Consts.DefaultColor;
        this.hueStyle = HueStyle.forCard(plainConfig);
        this.hueScreenStyle = HueStyle.forHueScreen(plainConfig, this.hueStyle);
        this.offColor = plainConfig.offColor || (this.hueStyle.colors ? Consts.OffColor : ColorExtended.ThemeColor);
        this.dialogOffColor = plainConfig.offColor || (this.hueScreenStyle.colors ? Consts.DialogOffColor : ColorExtended.ThemeColor);
        this.hueScreenBgColor = plainConfig.hueScreenBgColor || (this.hueScreenStyle.colors ? Consts.DialogBgColor : ColorExtended.ThemeColor);
        this.apiId = plainConfig.apiId;
        this.isVisible = HueLikeLightCardConfig.getBoolean(plainConfig.isVisible, true);

        this.style = plainConfig.style;
        this.card_mod = plainConfig.card_mod;

        // need some init?
        if (this._scenes == null || this.floor || this.area || this.label || this.expandGroups) {
            this._isInitialized = false;
        }
        else {
            this._isInitialized = true;
        }

        // the presets don't need hass - loaded here also for a config that needs no init (entities with scenes)
        // fire&forget, no need to wait for these
        this.ensurePresetsLoaded();
    }

    /**
     * Ensures all given entities have valid domains.
     */
    private validateEntities() {
        const entityIds = this.getEntities().getIdList();
        if (this.groupEntity) {
            entityIds.push(this.groupEntity);
        }
        entityIds.forEach(id => ensureEntityDomain(id, 'light', 'switch'));
    }

    /**
     * @returns boolean from plain config.
     * @param plain Plain value from config
     * @param def Default value if plain value is not filled
     */
    private static getBoolean(plain: boolean | undefined, def: boolean): boolean {
        if (plain == null)
            return def;
        return !!plain;
    }

    /**
     * @returns SliderType valid enum, default for empty or throws exception.
     */
    private static getSliderType(plain: SliderType | string | undefined): SliderType {
        if (!plain)
            return SliderType.Default;

        return tryParseEnum<SliderType>(SliderType, plain, 'Slider type');
    }

    /**
     * @returns IconSize as number, default for empty or throws exception.
     */
    private static getIconSize(plain: string | number | undefined): number {
        if (!plain)
            return Consts.IconSize[KnownIconSize.Original];

        if (typeof plain === 'number') {
            return plain;
        }

        plain = plain.toString().toLowerCase();
        const iconSize = tryParseEnum<KnownIconSize>(KnownIconSize, plain, 'Icon size');
        return Consts.IconSize[iconSize];
    }

    /**
     * @returns SceneOrder valid enum, default for empty or throws exception.
     */
    private static getSceneOrder(plain: string | undefined): SceneOrder {
        if (!plain)
            return SceneOrder.Default;

        return tryParseEnum<SceneOrder>(SceneOrder, plain, 'Scene order');
    }

    /**
     * @returns SceneProviders valid enum values, default for empty or throws exception.
     */
    private static getSceneProviders(plain: MaybeArray<string | SceneProvider> | undefined): SceneProvider[] {
        if (!plain) {
            return [SceneProvider.HaScenes];
        }

        const result: SceneProvider[] = [];
        if (typeof plain === 'string') {
            plain = [plain];
        }

        if (plain.length > 0) {
            plain.forEach(provider => {
                const parsed = tryParseEnum<SceneProvider>(SceneProvider, provider, 'Scene provider');
                if (!result.includes(parsed)) {
                    result.push(parsed);
                }
            });
        }

        return result;
    }

    /**
     * @returns Number of tile rows, default for empty or throws exception.
     */
    private static getTileRows(plain: number | undefined, def: number, name: string): number {
        if (plain == null)
            return def;

        if (!Number.isInteger(plain) || plain < 1 || plain > Consts.MaxTileRows) {
            throw new Error(`${name} '${plain}' is not valid. It must be a whole number from 1 to ${Consts.MaxTileRows}.`);
        }

        return plain;
    }

    /**
     * @returns array of SceneConfig - parsed from passed plain config.
     * @param plain Plain value from config
     */
    private static getScenesArray(plain: (string | SceneConfig)[] | undefined): SceneConfig[] | null {
        if (!plain)
            return null;

        if (plain.length > 0) {
            const result = new Array<SceneConfig>();
            for (let i = 0; i < plain.length; i++) {
                const scene = plain[i];
                const pScene = HueLikeLightCardConfig.getScene(scene, i);
                if (pScene) {
                    result.push(pScene);
                }
            }
            return result;
        }

        return [];
    }

    /**
     * @returns SceneConfig - parse from passed plain config value.
     * @param plain Plain value of one scene from config
     * @param index Index of value in array (for error message purposes)
     */
    private static getScene(plain: string | SceneConfig, index: number): SceneConfig {
        if (typeof plain === 'string') {
            return new SceneConfig(plain);
        }

        if (!plain.entity) {
            throw new Error(`Scene on index ${index} is missing 'entity' attribute, which is required.`);
        }

        const result = new SceneConfig(plain.entity);
        result.title = plain.title;
        result.icon = plain.icon;
        result.color = plain.color;
        result.activation = plain.activation;
        result.activationData = plain.activationData;

        return result;
    }

    public readonly entities?: string[] | HueLikeLightCardEntityConfigInterface[];
    public readonly floor?: string;
    public readonly area?: string;
    public readonly label?: string;
    public readonly groupEntity?: string;
    /** Replace the groups of lights by their lights (except `groupEntity`). */
    public readonly expandGroups: boolean;
    public readonly description?: string;
    public readonly iconSize: number;
    public readonly showSwitch: boolean;
    public readonly switchOnScene?: string;
    /** Entity whose state is shown next to the switch. */
    public readonly infoEntity?: string;
    public readonly slider: SliderType;
    public get scenes() {
        return this._scenes || [];
    }
    public readonly sceneOrder: SceneOrder;
    public readonly sceneProvider: SceneProvider[];
    /** Maximum number of rows with scenes in the Hue screen. */
    public readonly sceneRows: number;
    /** Maximum number of rows with lights in the Hue screen. */
    public readonly lightRows: number;
    public readonly actions: CardActions;
    public readonly allowZero: boolean;
    public readonly liveUpdate: boolean;
    public readonly theme: string;
    public readonly defaultColor: string;
    /** Style of the card. */
    public readonly hueStyle: HueStyle;
    /** Style of the Hue screen. */
    public readonly hueScreenStyle: HueStyle;
    public readonly offColor: string;
    /** offColor for the Hue screen heading (its Hue App default is darker than the card's). */
    private readonly dialogOffColor: string;
    public readonly hueScreenBgColor: string;
    public readonly apiId?: string;
    public readonly isVisible: boolean;

    /** Support for card-mod styling */
    public readonly style?: unknown;
    public readonly card_mod?: unknown;

    /**
     * @returns List of unique entity identifiers
     */
    public getEntities(): HueLikeLightCardEntityConfigCollection {
        const result = this.getDirectEntities();

        this._floorEntities && this._floorEntities.forEach(e => {
            result.push(new HueLikeLightCardEntityConfig(e));
        });
        this._areaEntities && this._areaEntities.forEach(e => {
            result.push(new HueLikeLightCardEntityConfig(e));
        });
        this._labelEntities && this._labelEntities.forEach(e => {
            result.push(new HueLikeLightCardEntityConfig(e));
        });

        return new HueLikeLightCardEntityConfigCollection(result);
    }

    /**
     * The automatic title, icon and scenes of the card are taken from these entities.
     * @returns Unique entity identifiers like in `getEntities`, but the groups are not replaced by their lights (see `expandGroups`).
     */
    public getOriginalEntityIds(): string[] {
        return removeDuplicates([...this.getConfiguredEntities().map(c => c.entity), ...this._loadedEntityIds]);
    }

    /**
     * @returns Entities from the `entity` and `entities` options.
     */
    private getConfiguredEntities(): HueLikeLightCardEntityConfig[] {
        // create list of entities (prepend entity and then insert all entities)
        const result: HueLikeLightCardEntityConfig[] = [];

        this.entity && result.push(new HueLikeLightCardEntityConfig(this.entity));
        this.entities && this.entities.forEach(e => {
            result.push(new HueLikeLightCardEntityConfig(e));
        });

        return result;
    }

    /**
     * @returns Default color as instance of Color.
     */
    public getDefaultColor(): Color {
        return ColorResolver.getColor(this.defaultColor);
    }

    /**
     * @returns Off color as instance of Color.
     */
    public getOffColor(): ColorExtended {
        return new ColorExtended(this.offColor);
    }

    /**
     * @returns Off color for the heading of hue-screen dialog.
     */
    public getDialogOffColor(): ColorExtended {
        return new ColorExtended(this.dialogOffColor);
    }

    /**
     * @returns Background color for hue-screen dialog. 
     */
    public getHueScreenBgColor(): ColorExtended {
        return new ColorExtended(this.hueScreenBgColor);
    }

    public hasSceneProvider(provider: SceneProvider): boolean {
        return this.sceneProvider.includes(provider);
    }

    private _isInitialized = false;

    /**
     * @returns If this config needs call to @method init, in order to be properly working.
     */
    public get isInitialized() {
        return this._isInitialized;
    }

    /**
     * Will try to load everything needed for this configuration, to be fully loaded.
     * Might throw some errors.
     */
    public async init(hass: HomeAssistant) {
        if (!hass)
            throw new Error('Hass instance must be passed!');

        // no need to do it again
        if (this._isInitialized)
            return;

        // init is running
        this._isInitialized = true;

        if (this.expandGroups) {
            this.expandConfiguredEntities(hass);
        }

        // load entities from floor if needed
        await this.tryLoadGroupInfo(hass, 'floor', this.floor,
            (client, floor) => client.getLightEntitiesFromFloor(floor),
            (info, client) => {
                this._floorEntities = info.lights;
                this.trySetGroupScenes(hass, client, info);
            });

        // load entities from area if needed
        await this.tryLoadGroupInfo(hass, 'area', this.area,
            (client, area) => client.getLightEntitiesFromArea(area),
            (info, client) => {
                this._areaEntities = info.lights;
                this.trySetGroupScenes(hass, client, info);
            });

        // load entities from label if needed
        await this.tryLoadGroupInfo(hass, 'label', this.label,
            (client, label) => client.getLightEntitiesFromLabel(label),
            info => {
                this._labelEntities = info.lights;
                this.trySetLabelIcon(info);
            });

        // load scenes as needed (scenes depend on already loaded entities):
        if (this.hasSceneProvider(SceneProvider.HaScenes)) {
            // fire&forget, no need to wait for these
            this._scenesLoading = this.tryLoadScenes(hass);
        }
        // end loading of scenes (the presets are loaded by the constructor)
    }

    // #region Expand groups

    /** Entities from the `entity` and `entities` options with groups replaced by their lights (only with `expandGroups`). */
    private _expandedEntities?: HueLikeLightCardEntityConfig[];

    /**
     * @returns New list of the entities from the `entity` and `entities` options (with groups replaced by their lights, if `expandGroups` is set),
     * without the entities of the floor, area and label.
     */
    private getDirectEntities(): HueLikeLightCardEntityConfig[] {
        return this._expandedEntities?.slice() ?? this.getConfiguredEntities();
    }

    private expandConfiguredEntities(hass: HomeAssistant) {
        const configured = this.getConfiguredEntities();
        const ids = this.expandEntityIds(hass, configured.map(c => c.entity));
        // a light configured next to its group keeps its title and icon
        this._expandedEntities = ids.map(id => configured.find(c => c.entity === id) ?? new HueLikeLightCardEntityConfig(id));
    }

    /**
     * @returns Unique entity identifiers with groups replaced by their lights. A group that can't be expanded is kept as a regular light.
     */
    private expandEntityIds(hass: HomeAssistant, entityIds: string[]): string[] {
        const result = removeDuplicates(entityIds.flatMap(entityId => {
            const expanded = LightGroups.expand(entityId, hass);
            if (expanded[0] === entityId && expanded.length === 1) {
                return expanded;
            }

            const lights = this.skipMissingEntities(hass, expanded, `Group '${entityId}'`);
            return lights.length ? lights : [entityId];
        }));

        result.filter(id => LightGroups.isGroup(id, hass))
            .forEach(id => log.warn(`Group '${id}' can't be expanded, none of its lights is available. It is used as a regular light.`));

        return result;
    }

    // #endregion

    // #region Auto load entities

    private _floorEntities?: string[];
    private _areaEntities?: string[];
    private _labelEntities?: string[];
    /** All entities loaded from the floor, area and label, before their groups are expanded. */
    private readonly _loadedEntityIds: string[] = [];

    /**
     * Will try to load light entities of a floor, area or label from HA WS.
     * Will also set title (if not configured) and let `onLoaded` store the entities and set the group specific parts.
     * Called only from `init`, which runs once per config (guarded by `_isInitialized`).
     * @param groupType - Type of the group (used in error messages).
     * @param groupName - Name of the group from config; nothing is loaded when not set.
     * @param load - Loads the group lights; returns null when the group does not exist.
     * @param onLoaded - Called with the loaded group, after the validation.
     * @throws Error with user-friendly message, when the group cannot be loaded, does not exist or has no lights.
     */
    private async tryLoadGroupInfo(
        hass: HomeAssistant,
        groupType: LightGroupType,
        groupName: string | undefined,
        load: Func2<HassWsClient, string, Promise<HassSearchLightsResult | null>>,
        onLoaded: Action2<HassSearchLightsResult, HassWsClient>
    ) {
        if (!groupName)
            return;

        const groupTypeTitle = groupType.charAt(0).toUpperCase() + groupType.slice(1);
        const client = new HassWsClient(hass);
        let lightsInfo: HassSearchLightsResult | null;

        try {
            lightsInfo = await load(client, groupName);
        }
        catch (error) {
            log.error('Cannot load light entities from HA.', error);

            // rethrow exception for UI
            throw new Error(`Cannot load entities from ${groupType} '${groupName}'. See console for more info.`);
        }

        if (lightsInfo == null) {
            throw new Error(`${groupTypeTitle} '${groupName}' does not exist.`);
        }

        lightsInfo.lights = this.skipMissingEntities(hass, lightsInfo.lights, `${groupTypeTitle} '${groupName}'`);

        // check for at least one light entity
        if (lightsInfo.lights.length === 0) {
            throw new Error(`${groupTypeTitle} '${groupName}' has no light entities.`);
        }

        this._loadedEntityIds.push(...lightsInfo.lights);
        if (this.expandGroups) {
            lightsInfo.lights = this.expandEntityIds(hass, lightsInfo.lights);
        }

        // if no title is given, use group name
        if (this._title == null) {
            this._title = lightsInfo.groupName;
        }

        onLoaded(lightsInfo, client);
    }

    /**
     * Disabled entities belong to their floor / area / label, but have no state and are not in `hass.entities` (#398).
     * Registered entities without a state are kept - they are only not loaded yet (Home Assistant is starting).
     * @param source - Where the entities come from (used in the warning).
     * @returns Entity identifiers without those that are disabled or don't exist.
     */
    private skipMissingEntities(hass: HomeAssistant, entityIds: string[], source: string): string[] {
        const missing = entityIds.filter(id => !hass.states[id] && !hass.entities?.[id]);
        if (missing.length) {
            log.warn(`${source}: skipping entities without a state (disabled?): ${missing.join(', ')}`);
        }
        return entityIds.filter(id => !missing.includes(id));
    }

    /**
     * Will set scenes from the loaded group, if no scenes are configured and all entities of this config belong to the group.
     * The group entities must already be stored (they are part of `getEntities`).
     */
    private trySetGroupScenes(hass: HomeAssistant, client: HassWsClient, lightsInfo: HassSearchLightsResult) {
        if (this._scenes == null && this.getEntities().length === lightsInfo.lights.length) {
            const loadedScenes = client.getScenesFromResult(lightsInfo.dataResult);
            this.setLoadedScenes(hass, loadedScenes);
        }
    }

    /**
     * Will set icon from the loaded label, if no icon is configured.
     */
    private trySetLabelIcon(lightsInfo: HassSearchLightsResult) {
        if (this._icon == null && lightsInfo.labelInfo?.icon) {
            this._icon = lightsInfo.labelInfo.icon;
        }
    }

    // #endregion

    private _scenesLoaded = false;
    private _scenesLoading = Promise.resolve();

    /** Resolved when the loading of the scenes started by `init` ends, it never rejects. */
    public get scenesLoaded(): Promise<void> {
        return this._scenesLoading;
    }

    /**
     * Will try to load scenes from HA WS, if no scenes are configured.
     */
    private async tryLoadScenes(hass: HomeAssistant) {
        if (this._scenesLoaded || this._scenes != null)
            return;

        this._scenesLoaded = true;

        const client = new HassWsClient(hass);

        try {

            /**
             * Potential optimization:
             * - load first areaInfo and check, if any other lights are in there (no need to call getArea so many times)
             * - areaResult can be passed to this method if some entities were loaded from area (this can be used with the point above)
             */

            // get entities, and create ordered list based on order of entities in config
            const entities = this.getOriginalEntityIds();
            const lightRelations = entities.map(entityId => {
                return { entityId };
            }) as EntityRelations[];

            // load all areas
            await Promise.all(lightRelations.map(async relation => {
                relation.area = await client.getArea(relation.entityId);
            }));

            // load scenes for areas
            await Promise.all(lightRelations.map(async relation => {
                if (relation.area) {
                    relation.areaScenes = await client.getScenes(relation.area);
                }
            }));

            // get all scenes - order depends on entity order in config
            let loadedScenes = lightRelations.filter(r => !!r.areaScenes).flatMap(r => r.areaScenes);
            loadedScenes = removeDuplicates(loadedScenes);

            this.setLoadedScenes(hass, loadedScenes);
        }
        catch (error) {
            log.error('Cannot load scenes from HA.', error);
        }
    }

    /**
     * Will set loaded scenes to this config (using configured ordering), without the disabled ones.
     */
    private setLoadedScenes(hass: HomeAssistant, loadedScenes: string[]) {
        loadedScenes = this.skipMissingEntities(hass, loadedScenes, 'Scenes');

        // a scene that is only not loaded yet has no name
        const getName = (id: string) => hass.states[id]?.attributes.friendly_name ?? id;
        const compareNames = (id1: string, id2: string) => caseInsensitiveStringCompare(getName(id1), getName(id2), hass.locale?.language);

        switch (this.sceneOrder) {
            case SceneOrder.NameAsc:
                loadedScenes.sort(compareNames);
                break;

            case SceneOrder.NameDesc:
                loadedScenes.sort((s1, s2) => compareNames(s2, s1));
                break;
        }

        // set to config
        this._scenes = HueLikeLightCardConfig.getScenesArray(loadedScenes);
    }

    /**
     * @returns IDs of the scenes from `scenes`, `switchOnScene` and the `scene` actions that don't exist or are disabled.
     */
    public getNotFoundSceneIds(hass: HomeAssistant): string[] {
        const sceneIds = [...this.scenes.map(s => s.entity), ...this.actions.getSceneIds()];
        if (this.switchOnScene) {
            sceneIds.push(this.switchOnScene);
        }
        return removeDuplicates(sceneIds).filter(id => isEntityNotFound(hass, id));
    }

    // #region Hue Presets

    /**
     * Get all presets (empty until they are loaded, see ensurePresetsLoaded)
     */
    public get presets(): PresetConfig[] {
        return this._presets;
    }

    /**
     * Presets of the hass-scene_presets addon, loaded once per page and shared by all configs. HA creates the cards
     * (and so their configs) again e.g. when switching views - every config loading the JSON on its own showed the Hue screen
     * without presets until the JSON came.
     */
    private static _sharedPresets: Promise<PresetConfig[]> | null = null;

    /**
     * Loads the presets from hass-scene_presets addon JSON, if they are not loaded yet (also when the previous loading failed).
     * @returns Promise resolved when the loading ends (at once without the Scene Presets provider), it never rejects.
     */
    public async ensurePresetsLoaded(): Promise<void> {
        if (!this.hasSceneProvider(SceneProvider.ScenePresets))
            return;

        HueLikeLightCardConfig._sharedPresets ??= HueLikeLightCardConfig.loadPresets();
        this._presets = await HueLikeLightCardConfig._sharedPresets;
    }

    private static async loadPresets(): Promise<PresetConfig[]> {
        try {
            const jsonUrl = '/assets/scene_presets/scene_presets.json';

            // Fetch the JSON data
            const response = await fetch(jsonUrl);
            if (response.status === 404) {
                log.warn('Hue Presets JSON not found. The hass-scene_presets addon may not be installed.');
                return [];
            }
            if (!response.ok)
                throw new Error(`Loading of '${jsonUrl}' failed with status ${response.status}.`);

            const data: LightingData = await response.json();

            // Create a map of categories for quick lookup
            const categoryMap = new Map<string, string>();
            data.categories.forEach(cat => {
                categoryMap.set(cat.id, cat.name);
            });

            // Convert presets to PresetConfig
            return data.presets.map(preset => ({
                preset: preset,
                categoryName: categoryMap.get(preset.categoryId)
            }));
        }
        catch (error) {
            log.error('Could not load Hue Presets from hass-scene_presets addon.', error);
            // can be temporary (e.g. HA is restarting) - the next config or the opened Hue screen tries it again
            HueLikeLightCardConfig._sharedPresets = null;
            return [];
        }
    }

    /**
     * @returns Targets for the activation of a preset - everything the card is configured with. The floor, area and label can be
     * configured by name, but hass-scene_presets knows only their ids (an unknown one is ignored without an error).
     */
    public getPresetTargets(): PresetTargets {
        const targets: PresetTargets = {};

        const entities = new HueLikeLightCardEntityConfigCollection(this.getDirectEntities());
        if (entities.length) {
            targets.entity_id = entities.getIdList();
        }
        if (this.floor) {
            targets.floor_id = HassWsClient.slugify(this.floor);
        }
        if (this.area) {
            targets.area_id = HassWsClient.slugify(this.area);
        }
        if (this.label) {
            targets.label_id = HassWsClient.slugify(this.label);
        }

        return targets;
    }

    // #endregion
}
