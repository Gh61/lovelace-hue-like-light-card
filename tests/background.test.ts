import { Background } from '../src/core/colors/background';
import { Color } from '../src/core/colors/color';

describe('Background', () => {
    const averageOf = (...colors: string[]) => new Background(colors.map(c => new Color(c))).getAverageColor().toString();

    it('should return the color itself as the average of one color', () => {
        expect(averageOf('#ffb46b')).toBe('rgb(255,180,107)');
    });

    it('should average the colors in linear RGB', () => {
        expect(averageOf('#ff0000', '#0000ff')).toBe('rgb(188,0,188)');
        expect(averageOf('#ffb46b', '#4060ff')).toBe('rgb(192,146,199)');
    });

    it('should count every light in the average', () => {
        expect(averageOf('#ff0000', '#ff0000', '#ff0000', '#0000ff')).toBe('rgb(225,0,137)');
    });
});
