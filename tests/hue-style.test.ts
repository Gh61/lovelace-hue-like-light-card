import { HueStyle } from '../src/types/hue-style';
import { HueLikeLightCardConfigInterface, HueStylePart } from '../src/types/types-config';

type PlainConfig = Omit<HueLikeLightCardConfigInterface, 'hueStyle' | 'hueScreenStyle'> & { hueStyle?: unknown, hueScreenStyle?: unknown };

function createStyle(config: PlainConfig): Record<HueStylePart, boolean> {
    return { ...HueStyle.forCard(config as HueLikeLightCardConfigInterface) };
}

function createScreenStyle(config: PlainConfig): Record<HueStylePart, boolean> {
    const plainConfig = config as HueLikeLightCardConfigInterface;
    return { ...HueStyle.forHueScreen(plainConfig, HueStyle.forCard(plainConfig)) };
}

const all = { borders: true, colors: true, controls: true, offShadow: true };
const none = { borders: false, colors: false, controls: false, offShadow: false };

describe('HueStyle', () => {
    let warnSpy: jest.SpyInstance;

    beforeEach(() => {
        warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    });

    afterEach(() => {
        warnSpy.mockRestore();
    });

    it('should turn on all parts by default', () => {
        expect(createStyle({})).toStrictEqual(all);
        expect(createStyle({ hueStyle: null })).toStrictEqual(all);
        expect(warnSpy).not.toHaveBeenCalled();
    });

    it('should turn all parts on or off by boolean', () => {
        expect(createStyle({ hueStyle: true })).toStrictEqual(all);
        expect(createStyle({ hueStyle: false })).toStrictEqual(none);
    });

    it('should turn on only the listed parts', () => {
        expect(createStyle({ hueStyle: ['borders', 'controls'] })).toStrictEqual({ ...none, borders: true, controls: true });
        expect(createStyle({ hueStyle: [] })).toStrictEqual(none);
    });

    it('should keep the parts not present in the object on', () => {
        expect(createStyle({ hueStyle: { controls: false } })).toStrictEqual({ ...all, controls: false });
        expect(createStyle({ hueStyle: { controls: false, colors: true } })).toStrictEqual({ ...all, controls: false });
        expect(createStyle({ hueStyle: {} })).toStrictEqual(all);
    });

    it('should throw on an unknown part', () => {
        expect(() => createStyle({ hueStyle: ['border'] })).toThrow(/'border' was not recognized.*'borders'/);
        expect(() => createStyle({ hueStyle: { shadow: false } })).toThrow(/'shadow' was not recognized/);
        expect(() => createStyle({ hueStyle: [{ controls: false }] })).toThrow(/\{"controls":false\}/);
    });

    it('should throw on a wrong value', () => {
        expect(() => createStyle({ hueStyle: 'controls' })).toThrow(/hueStyle must be/);
        expect(() => createStyle({ hueStyle: 1 })).toThrow(/hueStyle must be/);
        expect(() => createStyle({ hueStyle: { controls: 'off' } })).toThrow(/'controls' must be true or false/);
    });

    it('should use the deprecated options with a warning', () => {
        expect(createStyle({ hueBorders: false })).toStrictEqual({ ...all, borders: false });
        expect(warnSpy).toHaveBeenCalledTimes(1);

        expect(createStyle({ offShadow: false, hueBorders: true })).toStrictEqual({ ...all, offShadow: false });
        expect(warnSpy).toHaveBeenCalledTimes(3);
    });

    it('should prefer hueStyle over the deprecated options', () => {
        expect(createStyle({ hueStyle: true, hueBorders: false, offShadow: false })).toStrictEqual(all);
        expect(createStyle({ hueStyle: ['colors'], hueBorders: true })).toStrictEqual({ ...none, colors: true });
        expect(warnSpy).toHaveBeenCalledTimes(3);
    });

    describe('Hue screen', () => {
        it('should take the style of the card when hueScreenStyle is not set', () => {
            expect(createScreenStyle({})).toStrictEqual(all);
            expect(createScreenStyle({ hueStyle: ['controls'] })).toStrictEqual({ ...none, controls: true });
            expect(createScreenStyle({ hueStyle: { colors: false } })).toStrictEqual({ ...all, colors: false });
            expect(createScreenStyle({ hueBorders: false })).toStrictEqual({ ...all, borders: false });
        });

        it('should take nothing from the card when hueScreenStyle is set', () => {
            expect(createScreenStyle({ hueStyle: false, hueScreenStyle: true })).toStrictEqual(all);
            expect(createScreenStyle({ hueStyle: true, hueScreenStyle: false })).toStrictEqual(none);
            expect(createScreenStyle({ hueStyle: false, hueScreenStyle: ['borders'] })).toStrictEqual({ ...none, borders: true });
            expect(createScreenStyle({ hueStyle: false, hueScreenStyle: { colors: false } })).toStrictEqual({ ...all, colors: false });
            expect(createScreenStyle({ hueBorders: false, offShadow: false, hueScreenStyle: {} })).toStrictEqual(all);
        });

        it('should not change the style of the card', () => {
            expect(createStyle({ hueStyle: ['colors'], hueScreenStyle: false })).toStrictEqual({ ...none, colors: true });
        });

        it('should name hueScreenStyle in the errors', () => {
            expect(() => createScreenStyle({ hueScreenStyle: ['border'] })).toThrow(/^hueScreenStyle: part 'border' was not recognized/);
            expect(() => createScreenStyle({ hueScreenStyle: 'off' })).toThrow(/^hueScreenStyle must be/);
            expect(() => createScreenStyle({ hueScreenStyle: { colors: 1 } })).toThrow(/^hueScreenStyle: 'colors' must be true or false/);
        });
    });
});
