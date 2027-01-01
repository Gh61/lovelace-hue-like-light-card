import { LovelaceCardConfig } from '../src/ha/data/lovelace/config/card';
import { CardOption, EditorConfig } from '../src/editor/editor-config';
import { OptionParsers } from '../src/editor/option-parsers';
import './mockup-editor';

const type = 'custom:test';
const create = (config: Record<string, unknown>) => new EditorConfig({ type, ...config });

describe('EditorConfig', () => {
    it.each<[CardOption, unknown, unknown]>([
        ['slider', 'mushroom', 'mushroom'],
        ['iconSize', 'Big', 'big'],
        ['iconSize', 0.5, 0.5],
        ['apiId', 5, '5'],
        ['offColor', 'rgb(1, 2, 3)', 'rgb(1, 2, 3)'],
        ['offColor', '', undefined],
        ['groupEntity', '', undefined],
        ['sceneProvider', '', undefined],
        ['offHoldAction', '', undefined],
        ['onClickAction', 'scene', 'scene'],
        ['description', false, ''],
        ['showSwitch', 0, false],
        ['liveUpdate', 'sometimes', true],
        ['offColor', 'theme-color', 'theme-color'],
        ['defaultColor', 'cold', 'cold'],
        ['sceneProvider', 'ha-scenes', ['ha-scenes']],
        ['entity', 'switch.a', 'switch.a']
    ])('should read %s: %j', (option, value, expected) => {
        const config = create({ [option]: value });
        expect(config.get(option)).toEqual(expected);
        expect(config.isInvalid(option)).toBe(false);
    });

    it.each<[CardOption, unknown]>([
        ['slider', 'round'],
        ['iconSize', 'huge'],
        ['iconSize', '1.5'],
        ['title', { a: 1 }],
        ['title', 2026],
        ['offColor', 'rgb(1 2 3)'],
        ['offColor', 'var(--x)'],
        ['onClickAction', 'dance'],
        ['sceneProvider', {}],
        ['sceneProvider', 5],
        ['offColor', 'bluish'],
        ['defaultColor', 'theme-color'],
        ['sceneProvider', []],
        ['sceneProvider', ['other']],
        ['sceneRows', 7],
        ['scenes', 5],
        ['hueStyle', 'fancy'],
        ['tap_action', 'toggle'],
        ['tap_action', { action: 'dance' }],
        ['tap_action', { action: 'scene' }],
        ['entity', 'sensor.a']
    ])('should report invalid %s: %j', (option, value) => {
        const config = create({ [option]: value });
        expect(config.get(option)).toBeUndefined();
        expect(config.isInvalid(option)).toBe(true);
        expect(config.plain[option]).toEqual(value);
    });

    it('should not fail for any value of any option', () => {
        for (const option of Object.keys(OptionParsers)) {
            for (const value of [null, undefined, 5, 'x', '', true, false, [], {}, [null], [{}], { a: null }]) {
                expect(() => create({ [option]: value })).not.toThrow();
            }
        }
    });

    it('should not take members of an object for options', () => {
        expect(EditorConfig.isCardOption('constructor')).toBe(false);
        expect(EditorConfig.isCardOption('type')).toBe(false);
    });

    describe('with', () => {
        const plain = Object.freeze({ type, area: 'a', unknown: 1, slider: 'round', title: 'T' }) as LovelaceCardConfig;
        const config = new EditorConfig(plain);
        const entriesWith = (...args: Parameters<EditorConfig['with']>) => Object.entries(config.with(...args));

        it('should change only one option and keep the order', () => {
            expect(entriesWith('area', 'b')).toEqual([['type', type], ['area', 'b'], ['unknown', 1], ['slider', 'round'], ['title', 'T']]);
        });

        it('should add a new option to the end', () => {
            expect(entriesWith('icon', 'mdi:lamp')[5]).toEqual(['icon', 'mdi:lamp']);
        });

        it('should remove an option', () => {
            expect(entriesWith('area', undefined)).toEqual([['type', type], ['unknown', 1], ['slider', 'round'], ['title', 'T']]);
            expect(entriesWith('icon', undefined)).toEqual(Object.entries(plain));
        });

        it('should put an option in the place of the replaced ones', () => {
            expect(entriesWith('floor', 'f', ['area', 'slider'])).toEqual([['type', type], ['floor', 'f'], ['unknown', 1], ['title', 'T']]);
            expect(entriesWith('title', 'N', ['area'])).toEqual([['type', type], ['unknown', 1], ['slider', 'round'], ['title', 'N']]);
        });
    });
});
