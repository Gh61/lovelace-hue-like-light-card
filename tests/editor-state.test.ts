import { EditorState } from '../src/editor/editor-state';

const type = 'custom:test';

describe('EditorState', () => {
    afterEach(() => EditorState.clear());

    it('should call the listeners only when the open section changes', () => {
        const listener = jest.fn();
        const stop = EditorState.onChanged(listener);
        EditorState.set({ type }, false);
        expect(listener).toHaveBeenCalledTimes(0);
        EditorState.set({ type }, true);
        EditorState.set({ type, title: 'T' }, true);
        expect(listener).toHaveBeenCalledTimes(1);
        EditorState.clear();
        expect(listener).toHaveBeenCalledTimes(2);

        stop();
        EditorState.set({ type }, true);
        expect(listener).toHaveBeenCalledTimes(2);
    });

    it('should find the edited card also with the options that card-mod hides from the editor', () => {
        EditorState.set({ type, entities: [{ entity: 'light.a' }] }, true);
        expect(EditorState.isHueScreenOpen({ type, card_mod: { style: '' }, entities: [{ entity: 'light.a', card_mod: {} }] })).toBe(true);
        expect(EditorState.isHueScreenOpen({ type, entities: [{ entity: 'light.b' }] })).toBe(false);
    });
});
