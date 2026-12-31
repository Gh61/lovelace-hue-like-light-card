import { ColorGradient } from './core/colors/color-gradient';
import { Consts } from './types/consts';

export class VersionNotifier {
    public static toConsole() {
        const textInfo = VersionNotifier.getText();
        const consoleColors = new ColorGradient(Consts.VersionColors).getColors(textInfo.colorCount);

        /* eslint no-console: 0 */
        console.info(
            textInfo.result,
            ...consoleColors.map(c => 'font-weight:bold;color:white;background:' + c.toString())
        );
    }

    private static getText() {
        const cardName = Consts.CardElementName.toUpperCase() + ' ' + Consts.Version;
        let result = '%c';
        let colorCount = 1;
        for (let i = 0; i < cardName.length; i++) {
            result += cardName.charAt(i) + '%c';
            colorCount++;
        }

        return {
            result,
            colorCount
        };
    }
}
