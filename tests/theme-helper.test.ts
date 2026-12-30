import { ThemeHelper } from '../src/types/theme-helper';
import { Theme, Themes } from '../src/ha/data/ws-themes';
import { Consts } from '../src/types/consts';
import { HueDialog } from '../src/controls/dialog';

function createThemes(): Themes {
    return {
        default_theme: 'default',
        default_dark_theme: null,
        themes: {
            'my-theme': { 'primary-text-color': '#cdd6f4' },
            'glass-theme': { 'ha-dialog-surface-background': 'rgba(1, 2, 3, 0.5)' }
        },
        darkMode: true,
        theme: 'my-theme'
    } as unknown as Themes;
}

describe('ThemeHelper.applyTheme', () => {
    it('should not set the HA built-in theme for the default theme', () => {
        const element = document.createElement('div');

        ThemeHelper.applyTheme(element, createThemes(), Consts.ThemeDefault);

        expect(element.style.getPropertyValue('--primary-background-color')).toBe('');
        expect(element.style.getPropertyValue('--primary-text-color')).toBe('');
    });

    it('should set the local theme and reset it back to the global one', () => {
        const element = document.createElement('div');
        const themes = createThemes();

        ThemeHelper.applyTheme(element, themes, 'my-theme');
        expect(element.style.getPropertyValue('--primary-text-color')).toBe('#cdd6f4');

        ThemeHelper.applyTheme(element, themes, Consts.ThemeDefault);
        expect(element.style.getPropertyValue('--primary-text-color')).toBe('');
    });

    it('should apply the values of the other mode when the mode changes', () => {
        const element = document.createElement('div');
        const dark = createThemes();
        dark.themes['modes-theme'] = {
            modes: { light: { 'primary-text-color': '#111111' }, dark: { 'primary-text-color': '#eeeeee', 'only-dark': '1px' } }
        } as unknown as Theme;

        ThemeHelper.applyTheme(element, dark, 'modes-theme');
        expect(element.style.getPropertyValue('--primary-text-color')).toBe('#eeeeee');

        ThemeHelper.applyTheme(element, { ...dark, darkMode: false }, 'modes-theme');
        expect(element.style.getPropertyValue('--primary-text-color')).toBe('#111111');
        expect(element.style.getPropertyValue('--only-dark')).toBe('');
    });

    it.each([Consts.ThemeDefault, 'my-theme'])('should wait for the themes of HA (%s)', theme => {
        const element = document.createElement('div');

        expect(() => ThemeHelper.applyTheme(element, null, theme)).not.toThrow();
        expect(element.style).toHaveLength(0);
    });

    it('should apply the new values when the themes are reloaded', () => {
        const element = document.createElement('div');
        ThemeHelper.applyTheme(element, createThemes(), 'my-theme');

        const reloaded = createThemes();
        reloaded.themes['my-theme'] = { 'primary-text-color': '#ff0000' } as unknown as Theme;
        ThemeHelper.applyTheme(element, reloaded, 'my-theme');

        expect(element.style.getPropertyValue('--primary-text-color')).toBe('#ff0000');
    });
});

describe('ThemeHelper.setDialogThemeStyles', () => {
    const surface = '--ha-dialog-surface-background';

    function createDialog(): HueDialog {
        const dialog = document.createElement('div') as unknown as HueDialog;
        ThemeHelper.applyTheme(dialog, createThemes(), 'glass-theme');
        return dialog;
    }

    it('should keep the dialog surface of the card theme', () => {
        const dialog = createDialog();

        ThemeHelper.setDialogThemeStyles(dialog, '--hue-screen-background', false, true);

        expect(dialog.style.getPropertyValue(surface)).toBe('rgba(1, 2, 3, 0.5)');
    });

    it('should use the Hue screen background instead of the theme surface', () => {
        const dialog = createDialog();

        ThemeHelper.setDialogThemeStyles(dialog, '--hue-screen-background', false, false);

        expect(dialog.style.getPropertyValue(surface)).toBe('var(--hue-screen-background)');
    });
});
