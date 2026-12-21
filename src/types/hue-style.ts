import { ConsoleLogger } from '../core/console-logger';
import { HueLikeLightCardConfigInterface, HueStylePart } from './types-config';

const log = new ConsoleLogger('HueStyle');

const HueStyleParts: HueStylePart[] = ['borders', 'colors', 'controls', 'offShadow'];

/**
 * Parts of the card and the Hue screen that look like the Hue App, the others are taken from the HA theme (`hueStyle` option):
 * - `true` / `false` - all parts on / off (all are on by default),
 * - list - only the listed parts are on,
 * - object - the parts set to `false` are off, the others are on.
 *
 * The deprecated `hueBorders` and `offShadow` options turn off one part and are used only when `hueStyle` is not set.
 */
export class HueStyle implements Record<HueStylePart, boolean> {
    /** Rounded corners and the shadow around the card. */
    public readonly borders: boolean;
    /** Colors of the lights that are off, background of the Hue screen and its tiles. */
    public readonly colors: boolean;
    /** Switches and sliders. */
    public readonly controls: boolean;
    /** Inner shadow of the card when all lights are off. */
    public readonly offShadow: boolean;

    public constructor(plainConfig: HueLikeLightCardConfigInterface) {
        const parts = plainConfig.hueStyle != null
            ? HueStyle.parse(plainConfig.hueStyle)
            : HueStyle.createParts(true);

        HueStyle.applyDeprecated(parts, plainConfig, 'hueBorders', 'borders');
        HueStyle.applyDeprecated(parts, plainConfig, 'offShadow', 'offShadow');

        this.borders = parts.borders;
        this.colors = parts.colors;
        this.controls = parts.controls;
        this.offShadow = parts.offShadow;
    }

    private static createParts(value: boolean): Record<HueStylePart, boolean> {
        return Object.fromEntries(HueStyleParts.map(part => [part, value])) as Record<HueStylePart, boolean>;
    }

    /**
     * @param plain Plain value from config - can be anything the user wrote.
     * @throws Error with a user-friendly message for a wrong shape or unknown part.
     */
    private static parse(plain: unknown): Record<HueStylePart, boolean> {
        if (typeof plain === 'boolean') {
            return HueStyle.createParts(plain);
        }

        if (Array.isArray(plain)) {
            const parts = HueStyle.createParts(false);
            plain.forEach(part => parts[HueStyle.parsePart(part)] = true);
            return parts;
        }

        if (typeof plain === 'object' && plain !== null) {
            const parts = HueStyle.createParts(true);
            for (const [key, value] of Object.entries(plain)) {
                const part = HueStyle.parsePart(key);
                if (typeof value !== 'boolean') {
                    throw new Error(`hueStyle: '${part}' must be true or false, not '${JSON.stringify(value)}'.`);
                }
                parts[part] = value;
            }
            return parts;
        }

        throw new Error(`hueStyle must be true, false, a list of parts or an object, e.g. { controls: false }, not '${plain}'.`);
    }

    private static parsePart(plain: unknown): HueStylePart {
        const part = HueStyleParts.find(p => p === plain);
        if (!part) {
            const plainText = typeof plain === 'string' ? plain : JSON.stringify(plain);
            throw new Error(`hueStyle: part '${plainText}' was not recognized. Allowed values are: ${HueStyleParts.map(p => `'${p}'`).join(', ')}`);
        }
        return part;
    }

    private static applyDeprecated(parts: Record<HueStylePart, boolean>, plainConfig: HueLikeLightCardConfigInterface, optionName: 'hueBorders' | 'offShadow', part: HueStylePart) {
        const plain = plainConfig[optionName];
        if (plain == null) {
            return;
        }

        log.warn(`Option '${optionName}' is deprecated, use 'hueStyle' with the part '${part}' instead (see README - Hue style).`);
        if (plainConfig.hueStyle == null) {
            parts[part] = !!plain;
        }
    }
}
