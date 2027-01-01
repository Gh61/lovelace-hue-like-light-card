import { EditorCopy } from '../src/editor/editor-copy';
import { editorHass } from './mockup-editor';

const copy = async (getText?: () => string) => {
    const element = document.createElement(EditorCopy.ElementName) as EditorCopy;
    element.hass = editorHass;
    element.code = 'shown';
    element.getText = getText;
    document.body.appendChild(element);
    await element.updateComplete;
    const notified = new Promise(resolve => element.addEventListener('hass-notification', resolve));
    element.renderRoot.querySelector<HTMLElement>('ha-icon-button')!.click();
    await notified;
    return element;
};

describe('EditorCopy', () => {
    afterEach(() => Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }));

    it('should copy the shown code or the given text', async () => {
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        await copy();
        await copy(() => 'whole');
        expect(writeText.mock.calls).toEqual([['shown'], ['whole']]);
    });

    it('should copy also without the clipboard', async () => {
        let copied = '';
        document.execCommand = () => {
            const element = document.body.lastElementChild as EditorCopy;
            copied = element.renderRoot.querySelector('textarea')!.value;
            return true;
        };
        const element = await copy(() => 'whole');
        expect(copied).toBe('whole');
        expect(element.renderRoot.querySelector('textarea')).toBeNull();
    });
});
