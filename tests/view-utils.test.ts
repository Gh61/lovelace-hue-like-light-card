import { ViewUtils } from '../src/core/view-utils';

describe('ViewUtils.getHueVar', () => {
    it('should prefer the public variable over the default one', () => {
        expect(ViewUtils.getHueVar('background')).toBe('var(--hue-background, var(--hue-default-background))');
        expect(ViewUtils.getHueVar('tile-off-color', 'red')).toBe('var(--hue-tile-off-color, var(--hue-default-tile-off-color, red))');
    });
});

describe('ViewUtils.getDefaultVar', () => {
    it('should use only the default variable', () => {
        expect(ViewUtils.getDefaultVar('light-box-shadow')).toBe('var(--hue-default-light-box-shadow)');
        expect(ViewUtils.getDefaultVar('light-background', 'red')).toBe('var(--hue-default-light-background, red)');
    });
});

describe('ViewUtils.addThemeShadow', () => {
    const shadow = 'inset 0px 0px 10px rgba(0,0,0,0.2)';
    const originalCss = globalThis.CSS;

    // jsdom has no CSS.supports - `none` and `0` are valid values on their own, but not in a list
    beforeEach(() => {
        globalThis.CSS = { supports: (property: string, value: string) => property === 'box-shadow' && !/, (none|0)$/.test(value) } as unknown as typeof CSS;
    });

    afterEach(() => {
        globalThis.CSS = originalCss;
    });

    it('should add the theme shadow under the card shadow', () => {
        expect(ViewUtils.addThemeShadow(shadow, '0 2px 4px red')).toBe(`${shadow}, 0 2px 4px red`);
    });

    it('should keep only the card shadow when the theme has none', () => {
        expect(ViewUtils.addThemeShadow(shadow, '')).toBe(shadow);
        expect(ViewUtils.addThemeShadow(shadow, 'none')).toBe(shadow);
        expect(ViewUtils.addThemeShadow(shadow, '0')).toBe(shadow);
    });

    it('should return an empty shadow until the card shadow is known', () => {
        expect(ViewUtils.addThemeShadow('', '0 2px 4px red')).toBe('');
    });
});
