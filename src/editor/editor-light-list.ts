import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { Consts } from '../types/consts';
import { Action2 } from '../types/functions';
import { EditorItemList } from './editor-item-list';
import { EditorItemConfig } from './editor-item';

/**
 * Lights from the `entities` option with their titles and icons.
 */
@customElement(EditorLightList.ElementName)
export class EditorLightList extends EditorItemList {
    public static readonly ElementName = 'hue-editor-light-list' + Consts.ElementPostfix;
    public static readonly Domains = ['light', 'switch'];

    protected override readonly domains = EditorLightList.Domains;
    protected override readonly canRepeat = false;

    protected override get addLabel() {
        return this.text('editor.option.entities.add');
    }

    protected override renderDetails(item: EditorItemConfig, setValue: Action2<string, unknown>) {
        return html`<div class="columns">${this.renderTitle(item, setValue)}${this.renderIcon(item, setValue)}</div>`;
    }
}
