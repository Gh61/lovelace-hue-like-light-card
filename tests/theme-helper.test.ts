import { ThemeHelper } from '../src/types/theme-helper';
import { Themes } from '../src/ha/data/ws-themes';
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

    it('should apply the same theme again only when forced', () => {
        const element = document.createElement('div');
        const themes = createThemes();

        ThemeHelper.applyTheme(element, themes, 'my-theme');
        element.style.removeProperty('--primary-text-color');

        expect(ThemeHelper.applyTheme(element, themes, 'my-theme')).toBe(false);
        expect(element.style.getPropertyValue('--primary-text-color')).toBe('');

        expect(ThemeHelper.applyTheme(element, themes, 'my-theme', true)).toBe(true);
        expect(element.style.getPropertyValue('--primary-text-color')).toBe('#cdd6f4');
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
