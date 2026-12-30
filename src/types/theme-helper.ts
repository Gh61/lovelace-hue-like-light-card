import { applyThemesOnElement, invalidateThemeCache } from '../ha/common/dom/apply_themes_on_element';
import { Themes } from '../ha/data/ws-themes';
import { HueDialog } from '../controls/dialog';
import { Consts } from './consts';

/**
 * Contains methods with styles, that allow changing theme of single element.
 */
export class ThemeHelper {
    /**
     * Sets the dialog surface. The surface of the previous params must be removed before the theme is applied
     * (HueDialog.resetShow) - a theme of the card sets its surface on the dialog too.
     * @param themeSurface The dialog keeps the dialog surface of the theme (same as other HA dialogs), otherwise uses the hueBgColorVariable.
     */
    public static setDialogThemeStyles(dialog: HueDialog, hueBgColorVariable: string, detectThemeBg: boolean, themeSurface: boolean) {
        if (detectThemeBg) {
            // Detect theme color if needed
            ThemeHelper.detectThemeCardBackground(dialog, true, 1); // offset: 1 for dialog
        }

        if (!themeSurface) {
            // To help change themes on the fly
            dialog.style.setProperty(
                '--ha-dialog-surface-background',
                `var(${hueBgColorVariable})`
            );
        }
    }

    /** Definitions of the themes that are in the cache of applyThemesOnElement. */
    private static _cachedThemes: Themes['themes'] | null = null;

    /**
     * Applies the theme on given element. Call it when the themes change too - also the same theme can have
     * other values then (light / dark mode, themes reloaded in HA).
     */
    public static applyTheme(element: HTMLElement, themes: Themes | null, theme: string): void {
        // HA sets hass before the themes are loaded - applied when they come
        if (!themes)
            return;

        // the cache knows only the name and the mode of a theme - HA clears its own one when the themes are reloaded, this is a copy
        if (ThemeHelper._cachedThemes !== themes.themes) {
            ThemeHelper._cachedThemes = themes.themes;
            invalidateThemeCache();
        }

        // HA treats 'default' as its built-in theme, the card as the global theme - no theme only resets a previous local one
        applyThemesOnElement(element, themes, theme !== Consts.ThemeDefault ? theme : undefined);
        if (theme !== Consts.ThemeDefault) {
            element.dataset.themeLocal = theme;
        }
        else {
            delete element.dataset.themeLocal;
        }
    }

    /**
     * Will detect card background from theme on this element.
     */
    public static detectThemeCardBackground(element: HTMLElement, force = false, offset = 0): void {

        ThemeHelper.detectThemeVariable(
            element,
            Consts.ThemeCardBackground,
            Consts.ThemeCardPossibleBackgrounds,
            'hueBgDetected',
            force,
            offset);
    }

    /**
     * Will detect and set variable to the first possible value.
     * @param element Main card element which has possible local theme variables set in style.
     * @param targetVariable Name of the variable the will be set after the detection.
     * @param possibleVariables Names of possible variables ordered from most specific.
     * @param detectedIdentifier Name of data attribute, which will hold the detected variable name.
     * @param force If set will again detect the variable name even when the detectedIdentifier attribute is already set.
     * @param offset Offset for the possibleVariables parameter. When set to 1, first possible variable is skipped.
     */
    private static detectThemeVariable(element: HTMLElement, targetVariable: string, possibleVariables: string[],
        detectedIdentifier: string, force = false, offset = 0): void {
        if (element.dataset[detectedIdentifier] && !force)
            return;

        // if element has applied custom theme - check theme locally
        const detectLocally = !!element.dataset.themeLocal;

        let possibleVar;
        for (possibleVar of possibleVariables) {
            if (offset > 0) {
                offset--;
                continue;
            }

            // for local theme - check properties on elements style attribute
            if (detectLocally) {

                // iterate all number indexes from zero, till variable found or undefined is returned
                let exists = false;
                let index = 0;
                while (element.style[index]) {
                    const s = element.style[index];
                    if (s === possibleVar) {
                        exists = true;
                        break;
                    }

                    index++;
                }

                // if variable found - set as theme background
                if (exists) {
                    element.style.setProperty(
                        targetVariable,
                        `var(${possibleVar})`
                    );
                    break;
                }
            }
            else {
                element.style.setProperty(
                    targetVariable,
                    `var(${possibleVar})`
                );

                const cptStyle = getComputedStyle(element);
                const actValue = cptStyle.getPropertyValue(targetVariable);

                if (actValue)
                    break;
            }
        }

        let attrValue = (possibleVar || 'none');
        if (detectLocally) {
            attrValue += ';local';
        }

        element.dataset[detectedIdentifier] = attrValue;
    }
}