import { AutoContent } from '../src/editor/auto-content';
import { EditorConfig } from '../src/editor/editor-config';
import { HomeAssistant } from '../src/ha/types';
import './mockup-editor';
import { hassMockup } from './mockup-hass-states';

const testLight = hassMockup.states['light.test'];
const lamp = { ...testLight, entity_id: 'light.lamp', attributes: { ...testLight.attributes, friendly_name: 'Lamp' } };
const hass = { ...hassMockup, language: 'en', states: { ...hassMockup.states, 'light.lamp': lamp } } as HomeAssistant;
const wait = () => new Promise(resolve => setTimeout(resolve));

const create = () => {
    const onLoaded = jest.fn();
    const content = new AutoContent(onLoaded);
    const update = (config: Record<string, unknown>) => content.update(hass, new EditorConfig({ type: 'custom:test', ...config }));
    return { content, onLoaded, update };
};

describe('AutoContent', () => {
    it('should load the content again only for other lights', async () => {
        const { content, onLoaded, update } = create();
        update({ entity: 'light.test' });
        await wait();
        update({ entity: 'light.test', slider: 'none', title: 'Own' });
        await wait();
        expect(onLoaded).toHaveBeenCalledTimes(1);
        expect(content.title).toBe('Test Light');

        update({ entity: 'light.lamp' });
        expect(content.title).toBeUndefined();
        await wait();
        expect(onLoaded).toHaveBeenCalledTimes(2);
        expect(content.title).toBe('Lamp');
    });

    it('should ignore the content of previous lights', async () => {
        const { content, onLoaded, update } = create();
        update({ entity: 'light.test' });
        update({ entity: 'light.lamp' });
        await wait();
        expect(onLoaded).toHaveBeenCalledTimes(1);
        expect(content.title).toBe('Lamp');
    });

    it('should have no content without lights', async () => {
        const { content, onLoaded, update } = create();
        update({});
        await wait();
        expect(onLoaded).not.toHaveBeenCalled();
        expect([content.title, content.description, content.icon]).toEqual([undefined, undefined, undefined]);
    });
});
