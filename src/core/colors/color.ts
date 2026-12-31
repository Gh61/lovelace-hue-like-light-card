export type ColorMode = 'rgb' | 'hsv' | 'xy';

export class Color {
    private readonly _originalMode: ColorMode;
    private _red: number;
    private _green: number;
    private _blue: number;
    private _hsv: number[] | null;
    private _xy: number[] | null;
    private _opacity = 1;

    public static readonly LuminanceBreakingPoint = 192; // hue breaking point is pretty high

    public constructor(colorOrRedOrHueOrX: string | number, opacityOrGreenOrSaturationOrY?: number, blueOrValueOrBri?: number, opacity = 1, mode: ColorMode = 'rgb') {
        if (typeof colorOrRedOrHueOrX === 'string') {
            this.parse(colorOrRedOrHueOrX);
            this.setOpacity(opacityOrGreenOrSaturationOrY ?? this._opacity);
        }
        else if (mode === 'rgb') {
            this.setRgb(
                colorOrRedOrHueOrX,
                opacityOrGreenOrSaturationOrY ?? 0,
                blueOrValueOrBri ?? 0
            );
            this.setOpacity(opacity);
        }
        else if (mode === 'hsv') {
            this.setHsv(
                colorOrRedOrHueOrX,
                opacityOrGreenOrSaturationOrY ?? 0,
                blueOrValueOrBri ?? 0
            );
        }
        else if (mode === 'xy') {
            this.setXy(
                colorOrRedOrHueOrX,
                opacityOrGreenOrSaturationOrY ?? 0,
                blueOrValueOrBri ?? 0
            );
        }
        this._originalMode = mode;
    }

    /** Will validate and set new values to R, G, B */
    protected setRgb(r: number, g: number, b: number) {
        if (r < 0 || r > 255)
            throw new Error('Red value must be in range [0, 255].');
        if (g < 0 || g > 255)
            throw new Error('Green value must be in range [0, 255].');
        if (b < 0 || b > 255)
            throw new Error('Blue value must be in range [0, 255].');

        this._red = r;
        this._green = g;
        this._blue = b;
    }

    protected setHsv(h: number, s: number, v: number) {
        if (h < 0 || h > 360)
            throw new Error('Hue value must be in range [0, 360].');
        if (s < 0 || s > 1)
            throw new Error('Saturation value must be in range [0, 1].');
        if (v < 0 || v > 1)
            throw new Error('HSV Value must be in range [0, 1].');

        this._hsv = [h, s, v];

        // set also rgb
        const [r, g, b] = Color.hsv2rgb(h, s, v);
        this.setRgb(r, g, b);
    }

    protected setXy(x: number, y: number, brightness: number) {
        if (x < 0 || x > 1)
            throw new Error('X value must be in range [0, 1].');
        if (y <= 0 || y > 1)
            throw new Error('Y value must be in range (0, 1].');
        if (brightness < 0 || brightness > 254)
            throw new Error('Brightness value must be in range [0, 254].');

        this._xy = [x, y, brightness];

        // set also rgb
        const [r, g, b] = Color.xy2rgb(x, y, brightness);
        this.setRgb(r, g, b);
    }

    /** Will validate and set new value to opacity. */
    protected setOpacity(value: number) {
        if (value < 0)
            throw new Error('Minimal value for opacity is 0.');
        if (value > 1)
            throw new Error('Maximal value for opacity is 1.');

        // Round to 2 decimal places
        this._opacity = Math.round(value * 100) / 100;
    }

    /**
     * @returns the original mode in which was this color created.
     */
    public getOriginalMode(): ColorMode {
        return this._originalMode;
    }

    /**
     * @returns red color component of this color (value in range 0 - 255).
     */
    public getRed(): number {
        return this._red;
    }

    /**
     * @returns green color component of this color (value in range 0 - 255).
     */
    public getGreen(): number {
        return this._green;
    }

    /**
     * @returns blue color component of this color (value in range 0 - 255).
     */
    public getBlue(): number {
        return this._blue;
    }

    //#region HSV

    private ensureHSV(): number[] {
        if (!this._hsv) {
            this._hsv = Color.rgb2hsv(this.getRed(), this.getGreen(), this.getBlue());
        }
        return this._hsv;
    }

    /**
     * @returns Hue color component of this color (value in range 0 - 360),
     */
    public getHue(): number {
        return this.ensureHSV()[0];
    }

    /**
     * @returns Saturation color component of this color (value in range 0 - 1),
     */
    public getSaturation(): number {
        return this.ensureHSV()[1];
    }

    /**
     * @returns Value (from HSV) color component of this color (value in range 0 - 1),
     */
    public getValue(): number {
        return this.ensureHSV()[2];
    }

    //#endregion

    //#region XY

    private ensureXY(): number[] {
        if (!this._xy) {
            this._xy = Color.rgb2xy(this.getRed(), this.getGreen(), this.getBlue());
        }
        return this._xy;
    }

    /**
     * @returns X color component of this color (value in range 0 - 1),
     */
    public getX(): number {
        return this.ensureXY()[0];
    }

    /**
     * @returns Y color component of this color (value in range 0 - 1),
     */
    public getY(): number {
        return this.ensureXY()[1];
    }

    /**
     * @returns Brightness color component of this color (value in range 0 - 254),
     */
    public getBrightness(): number {
        return this.ensureXY()[2];
    }

    //#endregion

    /**
     * @returns opacity of this color (value in range 0 - 1).
     */
    public getOpacity(): number {
        return this._opacity;
    }

    /**
     * @returns relative luminance (0-255).
     */
    public getLuminance(): number {
        return this._red * 0.299 + this._green * 0.587 + this._blue * 0.114;
    }

    /**
     * Returns foreground for this color, either @param light (potentially white) or @param dark (potentially black).
     * @param offset: offset added to luminance: higher value => sooner dark foreground (can be negative)
     */
    public getForeground<T>(light: T, dark: T, offset: number): T {
        const luminance = this.getLuminance();
        return (luminance + offset) < Color.LuminanceBreakingPoint ? light : dark;
    }

    /**
    * Parses the given color string. Only supports color name, rgb(a) and hex format.
    */
    private parse(colorId: string, allowNames = true): void {
        if (colorId.startsWith('#')) {
            colorId = colorId.substring(1);

            const isHex3 = colorId.length === 3;
            const isHex4 = colorId.length === 4;
            const isHex6 = colorId.length === 6;
            const isHex8 = colorId.length === 8;

            if (!isHex3 && !isHex6 && !isHex4 && !isHex8) {
                throw new Error('Hex color format should have 3/6 letters or 4/8 letters for transparency.');
            }

            // parse all chars to integers
            const colorValues = [];
            for (let i = 0; i < colorId.length; i++) {
                const value = parseInt(colorId[i], 16);
                if (isNaN(value))
                    throw new Error(`Hex color format contains non hex characters - '${colorId[i]}'.`);

                colorValues.push(value);
            }

            if (isHex3 || isHex4) {
                this.setRgb(
                    colorValues[0] * 16 + colorValues[0],
                    colorValues[1] * 16 + colorValues[1],
                    colorValues[2] * 16 + colorValues[2]
                );
                if (isHex4)
                    this.setOpacity((colorValues[3] * 16 + colorValues[3]) / 255);

            }
            else if (isHex6 || isHex8) {
                this.setRgb(
                    colorValues[0] * 16 + colorValues[1],
                    colorValues[2] * 16 + colorValues[3],
                    colorValues[4] * 16 + colorValues[5]
                );
                if (isHex8)
                    this.setOpacity((colorValues[6] * 16 + colorValues[7]) / 255);
            }

        }
        else if (colorId.startsWith('rgb')) {
            const parts = colorId.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,?\s*(\d*(?:\.\d+\s*)?)\)$/);
            if (!parts) {
                throw new Error('Unrecognized color format rgb[a](...): ' + colorId);
            }
            else {
                // [ str, r, g, b, a|undefined ]
                this.setRgb(
                    parseInt(parts[1]),
                    parseInt(parts[2]),
                    parseInt(parts[3])
                );
                if (parts[4]?.length > 0) {
                    this.setOpacity(parseFloat(parts[4]));
                }
            }
        }
        else {
            if (allowNames) {
                // small hack: https://stackoverflow.com/a/47355187/1341409
                const ctx = document.createElement('canvas').getContext('2d');
                if (ctx != null) {
                    ctx.fillStyle = colorId;
                    this.parse(ctx.fillStyle, false); // standardized color format (hex)
                    return;
                }
            }

            throw new Error('Unrecognized color format: ' + colorId);
        }
    }

    public toString(): string {
        if (this._opacity < 1) {
            return `rgba(${this._red},${this._green},${this._blue},${this._opacity})`;
        }

        return `rgb(${this._red},${this._green},${this._blue})`;
    }

    // #region Utils

    /**
     * @param value sRGB channel in range [0,1]
     * @returns linear light value in range [0,1]
     */
    private static linearize(value: number) {
        return value > 0.04045
            ? Math.pow((value + 0.055) / 1.055, 2.4)
            : value / 12.92;
    }

    /**
     * @param value linear light value
     * @returns sRGB channel (inverse of `linearize`)
     */
    private static delinearize(value: number) {
        return value <= 0.0031308
            ? 12.92 * value
            : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
    }

    /**
     * @returns Color between this one and the other one.
     * @param ratio 0 = this color, 1 = the other one.
     */
    public mix(other: Color, ratio: number): Color {
        const mixValue = (from: number, to: number) => from + (to - from) * ratio;
        return new Color(
            Math.round(mixValue(this.getRed(), other.getRed())),
            Math.round(mixValue(this.getGreen(), other.getGreen())),
            Math.round(mixValue(this.getBlue(), other.getBlue())),
            mixValue(this.getOpacity(), other.getOpacity())
        );
    }

    /**
     * Averages the colors in linear RGB - the way light mixes (averaging sRGB values directly gives too dark colors).
     * @param colors At least one color, opacity is ignored.
     */
    public static average(colors: Color[]): Color {
        if (colors.length === 0)
            throw new Error('At least one color is needed for average.');

        const averageChannel = (getChannel: (color: Color) => number) => {
            const sum = colors.reduce((acc, color) => acc + Color.linearize(getChannel(color) / 255), 0);
            return Math.round(255 * Color.delinearize(sum / colors.length));
        };

        return new Color(
            averageChannel(c => c.getRed()),
            averageChannel(c => c.getGreen()),
            averageChannel(c => c.getBlue())
        );
    }

    /**
     * @param hue in range [0, 360]
     * @param saturation in range [0,1]
     * @param value in range [0,1]
     * @returns [r,g,b] each in range [0,255]
     * See: https://en.wikipedia.org/wiki/HSL_and_HSV#From_HSV
     */
    public static hsv2rgb(hue: number, saturation: number, value: number) {
        const chroma = value * saturation;
        const hue1 = hue / 60;
        const x = chroma * (1 - Math.abs((hue1 % 2) - 1));
        let r1 = 0, g1 = 0, b1 = 0;
        if (hue1 >= 0 && hue1 <= 1) {
            ([r1, g1, b1] = [chroma, x, 0]);
        }
        else if (hue1 >= 1 && hue1 <= 2) {
            ([r1, g1, b1] = [x, chroma, 0]);
        }
        else if (hue1 >= 2 && hue1 <= 3) {
            ([r1, g1, b1] = [0, chroma, x]);
        }
        else if (hue1 >= 3 && hue1 <= 4) {
            ([r1, g1, b1] = [0, x, chroma]);
        }
        else if (hue1 >= 4 && hue1 <= 5) {
            ([r1, g1, b1] = [x, 0, chroma]);
        }
        else if (hue1 >= 5 && hue1 <= 6) {
            ([r1, g1, b1] = [chroma, 0, x]);
        }

        const m = value - chroma;
        const [r, g, b] = [r1 + m, g1 + m, b1 + m];

        // Change r,g,b values from [0,1] to [0,255]
        return [Math.round(255 * r), Math.round(255 * g), Math.round(255 * b)];
    }

    /**
     * @param r in range [0,255]
     * @param g in range [0,255]
     * @param b in range [0,255]
     * @returns [hue, saturation, value] where hue is in range [0,360], saturation and value are in range [0,1]
     * See: https://en.wikipedia.org/wiki/HSL_and_HSV#HSV_to_RGB
     */
    public static rgb2hsv(r: number, g: number, b: number) {
        const rabs = r / 255;
        const gabs = g / 255;
        const babs = b / 255;
        const v = Math.max(rabs, gabs, babs);
        const diff = v - Math.min(rabs, gabs, babs);
        const diffc = (c: number) => (v - c) / 6 / diff + 1 / 2;
        const percentRoundFn = (num: number) => Math.round(num * 100) / 100;

        let h = 0, s;
        if (diff === 0) {
            h = s = 0;
        }
        else {
            s = diff / v;
            const rr = diffc(rabs);
            const gg = diffc(gabs);
            const bb = diffc(babs);

            if (rabs === v) {
                h = bb - gg;
            }
            else if (gabs === v) {
                h = (1 / 3) + rr - bb;
            }
            else if (babs === v) {
                h = (2 / 3) + gg - rr;
            }
            if (h < 0) {
                h += 1;
            }
            else if (h > 1) {
                h -= 1;
            }
        }
        return [
            Math.round(h * 360),
            percentRoundFn(s),
            percentRoundFn(v)
        ];
    }

    /**
     * @param x in range [0,1]
     * @param y in range (0,1]
     * @param brightness in range [0,254]
     * @returns [r,g,b] each in range [0,255]
     */
    public static xy2rgb(x: number, y: number, brightness: number) {
        if (x < 0 || x > 1)
            throw new Error('X value must be in range [0, 1].');
        if (y <= 0 || y > 1)
            throw new Error('Y value must be in range (0, 1].');
        if (brightness < 0 || brightness > 254)
            throw new Error('Brightness value must be in range [0, 254].');

        const z = 1 - x - y;
        const luminance = brightness / 254;
        const X = (luminance / y) * x;
        const Z = (luminance / y) * z;

        let r = X * 1.656492 - luminance * 0.354851 - Z * 0.255038;
        let g = -X * 0.707196 + luminance * 1.655397 + Z * 0.036152;
        let b = X * 0.051713 - luminance * 0.121364 + Z * 1.01153;

        r = Color.delinearize(r);
        g = Color.delinearize(g);
        b = Color.delinearize(b);

        return [
            Math.round(255 * Math.max(0, Math.min(1, r))),
            Math.round(255 * Math.max(0, Math.min(1, g))),
            Math.round(255 * Math.max(0, Math.min(1, b)))
        ];
    }

    /**
     * @param r in range [0,255]
     * @param g in range [0,255]
     * @param b in range [0,255]
     * @returns [x,y,brightness] where x and y are in range [0,1] and brightness is in range [0,254]
     */
    public static rgb2xy(r: number, g: number, b: number) {
        if (r < 0 || r > 255)
            throw new Error('Red value must be in range [0, 255].');
        if (g < 0 || g > 255)
            throw new Error('Green value must be in range [0, 255].');
        if (b < 0 || b > 255)
            throw new Error('Blue value must be in range [0, 255].');

        const red = r / 255;
        const green = g / 255;
        const blue = b / 255;

        const rLinear = Color.linearize(red);
        const gLinear = Color.linearize(green);
        const bLinear = Color.linearize(blue);

        const X = rLinear * 0.664511 + gLinear * 0.154324 + bLinear * 0.162028;
        const Y = rLinear * 0.283881 + gLinear * 0.668433 + bLinear * 0.047685;
        const Z = rLinear * 0.000088 + gLinear * 0.07231 + bLinear * 0.986039;

        const brightness = Math.round(Math.max(r, g, b) / 255 * 254);
        const sum = X + Y + Z;
        if (sum === 0) {
            return [0, 0, 0];
        }

        return [X / sum, Y / sum, brightness];
    }

    public static hueTempToRgb(kelvin: number) {
        const start = 2000;
        const tres = 4200;
        const end = 6500;

        const startRgb = [255, 180, 55];
        const tresRgb = [255, 255, 255];
        const endRgb = [190, 228, 243];

        /**
         * @param t normalized value 0 - 1
         * @param min Minimal returned value
         * @param max Maximal returned value
         */
        const linearScale = function (t: number, min: number, max: number): number {
            return (max - min) * t + min;
        };

        if (kelvin < start)
            kelvin = start;
        if (kelvin > end)
            kelvin = end;

        if (kelvin < tres) {
            const k = (kelvin - start) / (tres - start); // normalize
            const r1 = linearScale(k, startRgb[0], tresRgb[0]);
            const g1 = linearScale(k, startRgb[1], tresRgb[1]);
            const b1 = linearScale(k, startRgb[2], tresRgb[2]);
            return [
                Math.round(r1),
                Math.round(g1),
                Math.round(b1)
            ];
        }
        else {
            const k = (kelvin - tres) / (end - tres); // normalize
            const r2 = linearScale(k, tresRgb[0], endRgb[0]);
            const g2 = linearScale(k, tresRgb[1], endRgb[1]);
            const b2 = linearScale(k, tresRgb[2], endRgb[2]);
            return [
                Math.round(r2),
                Math.round(g2),
                Math.round(b2)
            ];
        }
    }

    // #endregion
}
