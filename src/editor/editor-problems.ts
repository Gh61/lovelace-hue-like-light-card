import { HomeAssistant } from '../ha/types';
import { localize } from '../localize/localize';
import { SceneProvider, SliderType } from '../types/types-config';
import { EditorActions } from './editor-actions';
import { CardOption, EditorConfig } from './editor-config';
import { LocalizeKey } from './editor-element';
import { EditorFeatures } from './editor-features';
import { EditorItem } from './editor-item';
import { EditorLightList } from './editor-light-list';
import { EditorSceneList } from './editor-scene-list';

export interface EditorProblem {
    /** The option as it is written in the config. */
    code: string;
    text: string;
}

/** Options of Home Assistant and UI eXtension, every card can have them. */
const HaOptions = ['type', 'visibility', 'grid_options', 'layout_options', 'view_layout', 'disabled', 'uix'];
const RemovedOptions = ['resources', 'disableOffShadow'];
const BooleanOptions: CardOption[] = ['expandGroups', 'showSwitch', 'allowZero', 'liveUpdate', 'isVisible', 'hueBorders', 'offShadow'];

const Lists = {
    entities: { domains: EditorLightList.Domains, keys: ['entity', 'title', 'icon'] },
    scenes: { domains: EditorSceneList.Domains, keys: ['entity', 'title', 'icon', 'color', 'activation', 'activationData'] }
};

/**
 * Finds options that do something else than the user could expect.
 */
export class EditorProblems {
    private readonly _problems: EditorProblem[] = [];

    private constructor(private readonly _hass: HomeAssistant, private readonly _config: EditorConfig) { }

    public static find(hass: HomeAssistant, config: EditorConfig): EditorProblem[] {
        return new EditorProblems(hass, config).check();
    }

    private check(): EditorProblem[] {
        Object.keys(this._config.plain).forEach(key => this.checkOption(key));
        EditorActions.Options
            .filter(option => EditorActions.hasUnusableDeprecated(this._config, option))
            .forEach(option => {
                const [name] = EditorActions.getDeprecated(option);
                this.add(`${name}: ${EditorProblems.shorten(this._config.plain[name])}`, 'editor.problem.invalid');
            });
        return this._problems;
    }

    private add(code: string, textKey: LocalizeKey): void {
        this._problems.push({ code, text: localize(this._hass, textKey) });
    }

    private checkOption(key: string): void {
        const value: unknown = this._config.plain[key];
        if (!EditorConfig.isCardOption(key)) {
            if (!HaOptions.includes(key)) {
                this.add(key, RemovedOptions.includes(key) ? 'editor.problem.removed' : 'editor.problem.unknown');
            }
            return;
        }
        if (value == null)
            return;

        const code = `${key}: ${EditorProblems.shorten(value)}`;
        if (this._config.isInvalid(key)) {
            this.add(code, 'editor.problem.invalid');
        }
        else if (BooleanOptions.includes(key) && typeof value !== 'boolean') {
            this.add(code, value ? 'editor.problem.asOn' : 'editor.problem.asOff');
        }
        else if (key === 'slider' && value === SliderType.Mushroom && !EditorFeatures.hasMushroom()) {
            this.add(code, 'editor.problem.noMushroom');
        }
        else if (key === 'sceneProvider' && this._config.get(key)?.includes(SceneProvider.ScenePresets) && !EditorFeatures.hasScenePresets(this._hass)) {
            this.add(code, 'editor.problem.noScenePresets');
        }
        else if (key === 'entities' || key === 'scenes') {
            this.checkList(key);
        }
    }

    private checkList(option: keyof typeof Lists): void {
        const { domains, keys } = Lists[option];
        this._config.get(option)!.forEach((plain, index) => {
            const item = EditorItem.parse(plain, domains);
            if (!item) {
                this.add(`${option}[${index}]: ${EditorProblems.shorten(plain)}`, 'editor.problem.invalidItem');
                return;
            }
            Object.keys(item)
                .filter(key => !keys.includes(key))
                .forEach(key => this.add(`${option}[${index}].${key}`, 'editor.problem.unknown'));
        });
    }

    private static shorten(value: unknown): string {
        const maxLength = 40;
        const text = typeof value === 'string' ? value : JSON.stringify(value);
        return text.length > maxLength ? text.substring(0, maxLength) + '…' : text;
    }
}
