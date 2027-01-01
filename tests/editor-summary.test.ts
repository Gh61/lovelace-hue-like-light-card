import { render } from 'lit';
import { EditorSummary, SummaryPart } from '../src/editor/editor-summary';
import { HomeAssistant } from '../src/ha/types';
import { hassMockup } from './mockup-hass-states';

const renderSummary = (...parts: SummaryPart[]) => {
    const element = document.createElement('div');
    render(EditorSummary.render({ ...hassMockup, language: 'en' } as HomeAssistant, parts), element);
    return element;
};

describe('EditorSummary', () => {
    it('should leave out empty parts and use the text for no parts', () => {
        expect(EditorSummary.create([null, 'a', false, undefined, 'b'], 'Nothing')).toEqual(['a', 'b']);
        expect(EditorSummary.create([null, false], 'Nothing')).toEqual(['Nothing']);
        expect(EditorSummary.create([null])).toEqual([]);
    });

    it('should show five parts', () => {
        expect(renderSummary('a', 'b', 'c', 'd', 'e').textContent).toBe('a · b · c · d · e');
    });

    it('should shorten more parts', () => {
        expect(renderSummary('a', 'b', 'c', 'd', 'e', 'f').textContent).toBe('a · b · c · d · +2 more');
    });

    it('should show a color as a dot', () => {
        const summary = renderSummary('a', { text: 'Off color', color: 'red' });
        expect(summary.textContent).toBe('a · Off color: ');
        expect(summary.querySelector<HTMLElement>('.color')!.style.background).toBe('red');
        expect(summary.querySelector('.color')!.getAttribute('aria-label')).toBe('red');
    });

    it('should describe a special color by its name', () => {
        const hass = { ...hassMockup, language: 'en' } as HomeAssistant;
        expect(EditorSummary.createColor(hass, 'editor.option.offColor', 'theme-color')).toBe('Off color: from theme');
        expect(EditorSummary.createColor(hass, 'editor.option.defaultColor', 'cold')).toBe('Default color: cold white');
        expect(EditorSummary.createColor(hass, 'editor.option.offColor', 'red')).toEqual({ text: 'Off color', color: 'red' });
    });

    it('should mark a warning', () => {
        expect(renderSummary({ warning: 'No lights' }).querySelector('.warning')!.textContent).toBe('No lights');
    });
});
