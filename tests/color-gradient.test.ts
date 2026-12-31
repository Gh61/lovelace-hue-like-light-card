import { ColorGradient } from '../src/core/colors/color-gradient';
import { Consts } from '../src/types/consts';

describe('ColorGradient', () => {
    const gradient = new ColorGradient(Consts.VersionColors);

    it('starts and ends with the first and the last color', () => {
        expect(gradient.getColor(0).toString()).toBe('rgb(0,70,255)');
        expect(gradient.getColor(0.5).toString()).toBe('rgb(255,0,243)');
        expect(gradient.getColor(1).toString()).toBe('rgb(255,139,0)');
    });

    it('mixes the colors between the stops', () => {
        expect(gradient.getColors(7).map(c => c.toString())).toEqual([
            'rgb(0,70,255)',
            'rgb(105,23,255)',
            'rgb(190,0,251)',
            'rgb(255,0,243)',
            'rgb(255,0,114)',
            'rgb(255,46,33)',
            'rgb(255,139,0)'
        ]);
    });
});
