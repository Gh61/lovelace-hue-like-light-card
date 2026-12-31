import { Color } from '../core/colors/color';
import { ColorExtended } from '../core/colors/color-extended';
import { Func1 } from '../types/functions';
import { HueLikeLightCardConfig } from '../types/config';
import { ensureEntityDomain, tryParseEnum } from '../types/extensions';
import { ClickAction, HueLikeLightCardConfigInterface, KnownIconSize, SliderType } from '../types/types-config';

/**
 * Turns a plain value from the config into the value that the card uses.
 * @throws Error when the card doesn't accept the value.
 */
type OptionParser<T = unknown> = Func1<unknown, T>;

function parseText(value: unknown): string {
    if (typeof value !== 'string')
        throw new Error('Text expected.');

    return value;
}

/** For options where the card takes an empty text as a missing option. */
function optional<T>(parser: OptionParser<T>): OptionParser<T | undefined> {
    return value => value === '' ? undefined : parser(value);
}

/** The card takes any value as true or false. */
function parseBoolean(value: unknown): boolean {
    return !!value;
}

function parseEntity(...domains: [string, ...string[]]): OptionParser<string | undefined> {
    return optional(value => {
        const entityId = parseText(value);
        ensureEntityDomain(entityId, ...domains);
        return entityId;
    });
}

/**
 * @returns whether the card can use the color (without the special values like `warm`).
 */
export function isColor(color: string): boolean {
    // the card draws unknown names and variables as black
    if (!CSS.supports('color', color) || color.includes('var('))
        return false;

    // the card doesn't know all the notations of CSS
    if (/^(#|rgb)/.test(color)) {
        try {
            new Color(color);
        }
        catch {
            return false;
        }
    }
    return true;
}

function parseColor(...specialValues: string[]): OptionParser<string | undefined> {
    return optional(value => {
        const color = parseText(value);
        if (!specialValues.includes(color) && !isColor(color))
            throw new Error(`'${color}' is not a color.`);

        return color;
    });
}

/** The items are checked by the section that shows them. */
function parseList(value: unknown): unknown[] {
    if (!Array.isArray(value))
        throw new Error('List expected.');

    return value;
}

/** Lets the card itself check the value. */
function checkByCard<K extends keyof HueLikeLightCardConfigInterface>(option: K): OptionParser<NonNullable<HueLikeLightCardConfigInterface[K]>> {
    return value => {
        new HueLikeLightCardConfig({ entity: 'light.any', [option]: value });
        return value as NonNullable<HueLikeLightCardConfigInterface[K]>;
    };
}

function parseDescription(value: unknown): string {
    return value === false ? '' : parseText(value);
}

function parseIconSize(value: unknown): KnownIconSize | number {
    const iconSize = checkByCard('iconSize')(value);
    return typeof iconSize === 'string' ? iconSize.toLowerCase() as KnownIconSize : iconSize;
}

/** The card accepts also an empty list, but there is no choice for it in the editor. */
function parseSceneProvider(value: unknown): string[] {
    const providers = (Array.isArray(value) ? value : [value]).map(parseText);
    if (!providers.length)
        throw new Error('At least one provider expected.');

    checkByCard('sceneProvider')(value);
    return providers;
}

/** Its `*Data` option is checked together with it by the card. */
function parseDeprecatedAction(value: unknown): ClickAction {
    return tryParseEnum<ClickAction>(ClickAction, parseText(value), 'Action');
}

function keepValue(value: unknown): unknown {
    return value;
}

/** All options of the card, a new option without a parser is reported by the compiler. */
export const OptionParsers = {
    entity: parseEntity('light', 'switch'),
    entities: parseList,
    area: parseText,
    floor: parseText,
    label: parseText,
    expandGroups: parseBoolean,
    groupEntity: parseEntity('light', 'switch'),
    showSwitch: parseBoolean,
    switchOnScene: parseEntity('scene'),

    title: parseText,
    description: parseDescription,
    icon: parseText,
    iconSize: parseIconSize,
    infoEntity: parseText,
    slider: checkByCard('slider') as OptionParser<SliderType>,
    allowZero: parseBoolean,
    liveUpdate: parseBoolean,

    hueStyle: checkByCard('hueStyle'),
    hueBorders: parseBoolean,
    offShadow: parseBoolean,
    offColor: parseColor(ColorExtended.ThemeColor),
    defaultColor: parseColor('warm', 'cold'),
    theme: parseText,

    scenes: parseList,
    sceneOrder: checkByCard('sceneOrder'),
    sceneProvider: optional(parseSceneProvider),
    sceneRows: checkByCard('sceneRows'),
    lightRows: checkByCard('lightRows'),
    hueScreenStyle: checkByCard('hueScreenStyle'),
    hueScreenBgColor: parseColor(ColorExtended.ThemeColor),

    tap_action: checkByCard('tap_action'),
    hold_action: checkByCard('hold_action'),
    double_tap_action: checkByCard('double_tap_action'),
    on_tap_action: checkByCard('on_tap_action'),
    on_hold_action: checkByCard('on_hold_action'),
    on_double_tap_action: checkByCard('on_double_tap_action'),
    off_tap_action: checkByCard('off_tap_action'),
    off_hold_action: checkByCard('off_hold_action'),
    off_double_tap_action: checkByCard('off_double_tap_action'),
    onClickAction: optional(parseDeprecatedAction),
    onClickData: keepValue,
    offClickAction: optional(parseDeprecatedAction),
    offClickData: keepValue,
    onHoldAction: optional(parseDeprecatedAction),
    onHoldData: keepValue,
    offHoldAction: optional(parseDeprecatedAction),
    offHoldData: keepValue,

    isVisible: parseBoolean,
    apiId: value => typeof value === 'number' ? String(value) : parseText(value),
    card_mod: keepValue,
    style: keepValue
} satisfies Record<keyof HueLikeLightCardConfigInterface, OptionParser>;

/** Values of the options after parsing. */
export type ParsedOptions = { [K in keyof typeof OptionParsers]: ReturnType<typeof OptionParsers[K]> };
