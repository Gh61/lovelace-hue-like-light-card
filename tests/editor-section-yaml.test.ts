import { EditorConfig } from '../src/editor/editor-config';
import { EditorCopy } from '../src/editor/editor-copy';
import { EditorYamlSection } from '../src/editor/section-yaml';
import { editorHass, HaYamlEditorMockup, SectionTester } from './mockup-editor';

const type = 'custom:test';

const create = async (config: Record<string, unknown>) => {
    const tester = await SectionTester.create<EditorYamlSection>(EditorYamlSection.ElementName, { type, ...config });
    const editor = tester.findAll<HaYamlEditorMockup>('ha-yaml-editor')[0];
    const validity: boolean[] = [];
    tester.section.addEventListener('code-validity', ev => validity.push((ev as CustomEvent<{ isValid: boolean }>).detail.isValid));
    const write = async (value: unknown, isValid = true) => {
        editor.dispatchEvent(new CustomEvent('value-changed', { detail: { value, isValid, errorMsg: isValid ? undefined : 'bad line' } }));
        await tester.update();
    };
    const getAlert = (alertType: string) => tester.findAll(`ha-alert[alert-type=${alertType}]`)[0]?.textContent;
    return { tester, editor, validity, write, getAlert };
};

describe('Editor - YAML code', () => {
    it('should apply the code without rewriting it', async () => {
        const { tester, editor, write } = await create({ title: 'T' });
        expect(editor.values).toEqual([{ title: 'T' }]);
        await write({ title: 'New' });
        expect(tester.changes).toEqual([{ type, title: 'New' }]);
        await write({ title: 'New' }); // only the formatting was changed
        editor.text = '# note\n';
        await write(undefined, false); // HA takes it as an error
        expect(tester.changes).toEqual([{ type, title: 'New' }, { type }]);
        expect(editor.values).toHaveLength(1);
    });

    it('should have the first line number as wide as those of the code', async () => {
        const { tester, editor, write } = await create({ title: 'T' });
        const getDigits = () => tester.findAll('.type')[0].style.getPropertyValue('--hue-editor-line-digits');
        expect(getDigits()).toBe('1');
        editor.text = 'title: T' + '\n'.repeat(9);
        await write({ title: 'T' });
        expect(getDigits()).toBe('2');
    });

    it('should show a change made in the form', async () => {
        const { tester, editor } = await create({ title: 'T' });
        tester.section.config = new EditorConfig({ type, title: 'Form' });
        await tester.update();
        expect(editor.values).toEqual([{ title: 'T' }, { title: 'Form' }]);
    });

    it('should not apply invalid code and replace it by a change in the form', async () => {
        const { tester, editor, validity, write, getAlert } = await create({ title: 'T' });
        for (const [value, isValid] of [[undefined, false], ['text', true], [[1], true]] as const) {
            await write(value, isValid);
            expect(getAlert('error')).toContain('The form shows the last valid configuration');
        }
        expect(tester.changes).toHaveLength(0);

        tester.section.config = new EditorConfig({ type, title: 'Form' });
        await tester.update();
        expect(editor.values).toHaveLength(2);
        expect(getAlert('error')).toBeUndefined();
        expect(validity[0]).toBe(false);
        expect(validity[validity.length - 1]).toBe(true);
    });

    it('should ignore the type', async () => {
        const { tester, write, getAlert } = await create({ title: 'T' });
        await write({ type: 'custom:other', title: 'New' });
        expect(tester.changes).toEqual([{ type, title: 'New' }]);
        expect(getAlert('warning')).toContain('type can\'t be changed here');
    });

    it('should copy the whole configuration', async () => {
        const { tester } = await create({ title: 'T' });
        expect(tester.findAll<EditorCopy>(EditorCopy.ElementName)[0].getText!()).toBe('type: custom:test\n{"title":"T"}');
    });

    it('should count the problems in the summary', () => {
        const getSummary = (config: Record<string, unknown>) => EditorYamlSection.getSummary(editorHass, new EditorConfig({ type, ...config }));
        expect(getSummary({})).toEqual(['The configuration as code']);
        expect(getSummary({ foo: 1, slider: 'round' })).toEqual([{ warning: 'Check the options: 2' }]);
    });

    it('should not rewrite the code when only the order of the options is different', async () => {
        const { tester, editor } = await create({ card_mod: {}, title: 'T' });
        tester.section.config = new EditorConfig({ type, title: 'T', card_mod: {} });
        await tester.update();
        expect(editor.values).toHaveLength(1);
    });
});
