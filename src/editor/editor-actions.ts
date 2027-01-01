import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { CardActions, CardGesture } from '../types/card-actions';
import { CardActionConfig, CardActionName, HueLikeLightCardConfigInterface } from '../types/types-config';
import { EditorConfig } from './editor-config';
import { EditorSummary } from './editor-summary';

type LightsState = '' | 'on_' | 'off_';
export type ActionOption = `${LightsState}${CardGesture}_action`;

/** Deprecated options replaced by the option for one state of the lights. */
const DeprecatedOptions = {
    on_tap_action: ['onClickAction', 'onClickData'],
    off_tap_action: ['offClickAction', 'offClickData'],
    on_hold_action: ['onHoldAction', 'onHoldData'],
    off_hold_action: ['offHoldAction', 'offHoldData']
} as const;

type DeprecatedActionOption = typeof DeprecatedOptions[keyof typeof DeprecatedOptions][number];

/**
 * Actions of the card for its gestures as they are shown in the editor.
 */
export class EditorActions {
    public static readonly Options: readonly ActionOption[] = [
        'tap_action', 'hold_action', 'double_tap_action',
        'on_tap_action', 'on_hold_action', 'on_double_tap_action',
        'off_tap_action', 'off_hold_action', 'off_double_tap_action'
    ];

    /** Actions offered by the editor, `fire-dom-event` can be set only in YAML. */
    public static readonly Names: readonly CardActionName[] = [
        'hue-screen', 'more-info', 'toggle', 'turn-on', 'turn-off', 'scene', 'navigate', 'url', 'perform-action', 'assist', 'none'
    ];

    private static readonly NotSet: CardActionConfig = { action: 'none' };
    private static readonly OwnNames = ['hue-screen', 'turn-on', 'turn-off', 'scene'] as const;

    /**
     * @returns the deprecated options that set the same as the given one.
     */
    public static getDeprecated(option: ActionOption): readonly DeprecatedActionOption[] {
        return option in DeprecatedOptions ? DeprecatedOptions[option as keyof typeof DeprecatedOptions] : [];
    }

    /**
     * @returns the action set by the option or by the deprecated options it replaces, undefined when nothing valid is set.
     */
    public static getAction(config: EditorConfig, option: ActionOption): CardActionConfig | undefined {
        const action = config.get(option);
        const deprecated = EditorActions.getDeprecated(option);
        if (action || !deprecated.length || !config.get(deprecated[0]))
            return action;

        return config.resolveOnce(option, () => EditorActions.resolveDeprecated(config, option));
    }

    /**
     * @returns whether the deprecated options are used, but the card can't use them (e.g. an action without its data).
     */
    public static hasUnusableDeprecated(config: EditorConfig, option: ActionOption): boolean {
        const [name] = EditorActions.getDeprecated(option);
        const action = name && config.get(name);
        return !!action && action !== 'default' && !EditorActions.getAction(config, option);
    }

    private static resolveDeprecated(config: EditorConfig, option: ActionOption): CardActionConfig | undefined {
        const { gesture, isOn } = EditorActions.parseOption(option);
        const deprecated = EditorActions.getDeprecated(option).map(name => [name, config.plain[name]]);
        const general = { [`${gesture}_action`]: EditorActions.NotSet };
        try {
            // `default` means not set, the general action is returned then
            const result = new CardActions({ ...general, ...Object.fromEntries(deprecated) }).getAction(gesture, isOn);
            return result === EditorActions.NotSet ? undefined : result;
        }
        catch {
            return undefined;
        }
    }

    /**
     * @returns the action that is used when the option isn't set.
     */
    public static getDefaultAction(config: EditorConfig, option: ActionOption): CardActionConfig {
        const { gesture, isOn, isGeneral } = EditorActions.parseOption(option);
        const general: ActionOption = `${gesture}_action`;
        const plain: HueLikeLightCardConfigInterface = isGeneral ? {} : { [general]: config.get(general) };
        return new CardActions(plain).getAction(gesture, isOn);
    }

    private static parseOption(option: ActionOption): { gesture: CardGesture, isOn: boolean, isGeneral: boolean } {
        const [, state, gesture] = /^(on_|off_)?(.+)_action$/.exec(option)!;
        return { gesture: gesture as CardGesture, isOn: state !== 'off_', isGeneral: !state };
    }

    /** Texts of HA are used where it has them. */
    public static getLabel(hass: HomeAssistant, option: ActionOption): string {
        const { gesture, isOn, isGeneral } = EditorActions.parseOption(option);
        const label = hass.localize(`ui.panel.lovelace.editor.card.generic.${gesture}_action`);
        return isGeneral
            ? `${label} (${hass.localize('ui.panel.lovelace.editor.card.config.optional')})`
            : localize(hass, isOn ? 'editor.action.whenOn' : 'editor.action.whenOff', '%s', label);
    }

    public static getActionName(hass: HomeAssistant, name: string): string {
        const ownName = EditorActions.OwnNames.find(own => own === name);
        const haName = name === 'call-service' ? 'perform-action' : name;
        return ownName
            ? localize(hass, `editor.action.type.${ownName}`)
            : hass.localize(`ui.panel.lovelace.editor.action-editor.actions.${haName as 'none'}`) || name;
    }

    /**
     * @returns name of the action together with what it is used for.
     */
    public static describe(hass: HomeAssistant, action: CardActionConfig): string {
        const name = EditorActions.getActionName(hass, action.action);
        const target = EditorActions.getTarget(hass, action);
        return target ? `${name} (${target})` : name;
    }

    private static getTarget(hass: HomeAssistant, action: CardActionConfig): string | undefined {
        switch (action.action) {
            case 'scene':
                return EditorSummary.getEntityName(hass, action.scene);
            case 'more-info':
                return action.entity && EditorSummary.getEntityName(hass, action.entity);
            case 'navigate':
                return action.navigation_path;
            case 'url':
                return action.url_path;
            case 'perform-action':
                return action.perform_action;
            default:
                return undefined;
        }
    }

    /** Short text for the summary. */
    public static getSummary(hass: HomeAssistant, option: ActionOption, action: CardActionConfig): string {
        const { gesture, isOn, isGeneral } = EditorActions.parseOption(option);
        const label = localize(hass, `editor.gesture.${gesture}`);
        const labelWithState = isGeneral ? label : localize(hass, isOn ? 'editor.action.whenOn' : 'editor.action.whenOff', '%s', label);
        return `${labelWithState}: ${EditorActions.describe(hass, action)}`;
    }
}
