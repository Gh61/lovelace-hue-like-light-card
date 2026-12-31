import { LovelaceCardConfig } from '../ha/data/lovelace/config/card';
import { ActionOption, EditorActions } from './editor-actions';
import { CardOption, EditorConfig } from './editor-config';
import { EditorHueStyle } from './editor-hue-style';

const StyleOptions = ['hueBorders', 'offShadow'] as const;

/**
 * Deprecated options of the card and their replacement by the new ones.
 */
export class EditorDeprecated {
    /**
     * @returns the deprecated options in the config that can be replaced.
     */
    public static getOptions(config: EditorConfig): CardOption[] {
        const actions = EditorDeprecated.getActionOptions(config).flatMap(option => EditorActions.getDeprecated(option));
        return [...actions, ...StyleOptions].filter(option => config.plain[option] != null);
    }

    /**
     * @returns config with the new options that do the same as the deprecated ones.
     */
    public static replace(config: EditorConfig): LovelaceCardConfig {
        let result = config;
        for (const option of EditorDeprecated.getActionOptions(config)) {
            const action = EditorActions.getAction(result, option);
            result = new EditorConfig(result.with(option, action, [...EditorActions.getDeprecated(option)]));
        }

        if (StyleOptions.some(option => config.plain[option] != null)) {
            const style = EditorHueStyle.getStyle(config, 'hueStyle');
            const offParts = (['borders', 'offShadow'] as const).filter(part => !style[part]);
            const hueStyle = config.plain.hueStyle ?? (offParts.length ? Object.fromEntries(offParts.map(part => [part, false])) : undefined);
            result = new EditorConfig(result.with('hueStyle', hueStyle, [...StyleOptions]));
        }
        return result.plain;
    }

    /** Actions the card doesn't accept can't be replaced, they are reported with the other invalid values. */
    private static getActionOptions(config: EditorConfig): ActionOption[] {
        return EditorActions.Options.filter(option => {
            const [action, data] = EditorActions.getDeprecated(option);
            if (!action || config.isInvalid(action) || config.isInvalid(option))
                return false;

            const isSet = config.plain[action] != null || config.plain[data] != null;
            return isSet && !EditorActions.hasUnusableDeprecated(config, option);
        });
    }
}
