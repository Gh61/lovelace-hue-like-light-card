import { EditorConfig } from '../src/editor/editor-config';
import { EditorDeprecated } from '../src/editor/editor-deprecated';
import './mockup-editor';

const type = 'custom:test';
const replace = (config: Record<string, unknown>) => {
    const result: Record<string, unknown> = EditorDeprecated.replace(new EditorConfig({ type, ...config }));
    delete result.type;
    return result;
};
const getOptions = (config: Record<string, unknown>) => EditorDeprecated.getOptions(new EditorConfig({ type, ...config }));

describe('EditorDeprecated', () => {
    // deprecated options
    beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));

    it('should replace the actions at their places', () => {
        const config = { offHoldAction: 'scene', offHoldData: 'scene.a', title: 'T', onClickAction: 'turn-off' };
        expect(getOptions(config)).toEqual(['onClickAction', 'offHoldAction', 'offHoldData']);
        expect(Object.entries(replace(config))).toEqual([
            ['off_hold_action', { action: 'scene', scene: 'scene.a' }],
            ['title', 'T'],
            ['on_tap_action', { action: 'turn-off' }]
        ]);
    });

    it('should only remove the default action and options without effect', () => {
        expect(replace({ onClickAction: 'default', offClickData: 'scene.a' })).toEqual({});
        expect(replace({ onClickAction: 'none', on_tap_action: { action: 'toggle' } })).toEqual({ on_tap_action: { action: 'toggle' } });
    });

    it('should replace the style', () => {
        expect(replace({ hueBorders: false })).toEqual({ hueStyle: { borders: false } });
        expect(replace({ hueBorders: false, offShadow: false })).toEqual({ hueStyle: { borders: false, offShadow: false } });
        expect(replace({ hueBorders: true })).toEqual({});
        expect(replace({ hueBorders: false, hueStyle: ['colors'] })).toEqual({ hueStyle: ['colors'] });
    });

    it('should leave out what can not be replaced', () => {
        for (const config of [{}, { hueStyle: false }, { onClickAction: 'foo' }, { onClickAction: 'scene' }]) {
            expect(getOptions(config)).toEqual([]);
            expect(replace(config)).toEqual(config);
        }
    });
});
