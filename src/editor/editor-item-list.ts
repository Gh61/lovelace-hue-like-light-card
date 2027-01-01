import { css, CSSResultGroup, html, nothing, PropertyValues, TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { Action, Action1, Action2 } from '../types/functions';
import { EditorElement, EditorField } from './editor-element';
import { EditorItem, EditorItemConfig } from './editor-item';
import { EditorSummary } from './editor-summary';

export interface IItemsChangeEventDetail {
    /** New list for the config. */
    items: unknown[];
}

/**
 * List of lights or scenes that can be sorted, the settings of an item are opened inside of its row.
 * Never changes the list itself, a new one is sent by the `items-change` event.
 */
export abstract class EditorItemList extends EditorElement {
    /** The list from the config, it can contain also items that the card can't use. */
    @property({ attribute: false })
    public items: readonly unknown[] = [];

    @state()
    private _openIndex: number | null = null;
    private _openEntity?: string;

    protected abstract readonly domains: string[];
    protected abstract readonly addLabel: string;
    /** Whether the same entity can be in the list more than once. */
    protected abstract readonly canRepeat: boolean;

    /**
     * @param setValue Changes one setting of the item, undefined removes it.
     */
    protected abstract renderDetails(item: EditorItemConfig, setValue: Action2<string, unknown>): TemplateResult;

    /** Rendered in front of the name of the item. */
    protected renderBadge?(item: EditorItemConfig): TemplateResult | typeof nothing;

    /** Called when the settings of another item are shown. */
    protected onItemOpened?(item: EditorItemConfig): void;

    /** The list can be changed also elsewhere, e.g. in the YAML code. */
    protected override willUpdate(changedProps: PropertyValues<this>): void {
        if (changedProps.has('items') && this._openIndex != null) {
            const entities = this.items.map(plain => EditorItem.parse(plain, this.domains)?.entity);
            if (entities[this._openIndex] !== this._openEntity) {
                const index = entities.indexOf(this._openEntity);
                this._openIndex = index < 0 ? null : index;
            }
        }
    }

    private toggleItem(item: EditorItemConfig, index: number): void {
        const isOpen = this._openIndex === index;
        this._openIndex = isOpen ? null : index;
        this._openEntity = item.entity;
        this.onItemOpened?.(item);
    }

    private changeItems(change: Action1<unknown[]>): void {
        const items = [...this.items];
        change(items);
        this.dispatchEvent(new CustomEvent<IItemsChangeEventDetail>('items-change', { detail: { items } }));
    }

    private addItem(entityId: unknown): void {
        this.resetField(this.addLabel); // the added entity would stay in the input
        if (entityId) {
            this.changeItems(items => items.push(entityId));
        }
    }

    private removeItem(index: number): void {
        if (this._openIndex != null && this._openIndex >= index) {
            this._openIndex = this._openIndex === index ? null : this._openIndex - 1;
        }
        this.changeItems(items => items.splice(index, 1));
    }

    private moveItem(ev: CustomEvent<{ oldIndex: number, newIndex: number }>): void {
        ev.stopPropagation();
        const { oldIndex, newIndex } = ev.detail;
        this.changeItems(items => {
            // the settings stay opened at the same item
            const isOpen = items.map((_, i) => i === this._openIndex);
            for (const list of [items, isOpen]) {
                list.splice(newIndex, 0, ...list.splice(oldIndex, 1));
            }
            this._openIndex = isOpen.includes(true) ? isOpen.indexOf(true) : null;
        });
    }

    protected renderTitle(item: EditorItemConfig, setValue: Action2<string, unknown>): TemplateResult {
        return this.renderField({
            label: this.text('editor.option.title'),
            selector: { text: {} },
            placeholder: EditorSummary.getEntityName(this.hass, item.entity),
            value: item.title,
            onChange: value => setValue('title', value)
        });
    }

    protected renderIcon(item: EditorItemConfig, setValue: Action2<string, unknown>, field: Partial<EditorField> = {}): TemplateResult {
        return this.renderField({
            label: this.text('editor.option.icon'),
            selector: { icon: {} },
            context: { icon_entity: item.entity },
            value: item.icon,
            onChange: value => setValue('icon', value),
            ...field
        });
    }

    protected override render() {
        const usedEntities = this.canRepeat
            ? []
            : this.items.map(plain => EditorItem.parse(plain, this.domains)?.entity).filter(id => id != null);

        return html`
            ${this.items.length ? html`<ha-sortable handle-selector=".handle" draggable-selector=".item" @item-moved=${this.moveItem}>
                <div class="items">${this.items.map((plain, index) => this.renderItem(plain, index))}</div>
            </ha-sortable>` : nothing}
            ${this.renderField({
        label: this.addLabel,
        selector: { entity: { exclude_entities: usedEntities, filter: { domain: this.domains } } },
        value: undefined,
        onChange: value => this.addItem(value)
    })}
        `;
    }

    private renderItem(plain: unknown, index: number) {
        const item = EditorItem.parse(plain, this.domains);
        const isOpen = this._openIndex === index;
        const name = item ? EditorSummary.getItemName(this.hass, item) : this.text('editor.item.invalid');
        const id = item?.entity ?? JSON.stringify(plain);

        return html`<div class="item">
            <div class="row">
                <div class="handle"><ha-icon icon="mdi:drag-horizontal-variant"></ha-icon></div>
                ${item ? this.renderBadge?.(item) : nothing}
                <div class="name">
                    <div>${name}</div>
                    ${id !== name ? html`<div class="helper">${id}</div>` : nothing}
                </div>
                ${item ? this.renderEditButton(item, name, index, isOpen) : nothing}
                ${this.renderButton(this.text('editor.item.remove', item ? name : id), 'mdi:close', () => this.removeItem(index))}
            </div>
            ${item && isOpen ? this.renderOpenItem(item, index) : nothing}
        </div>`;
    }

    private renderOpenItem(item: EditorItemConfig, index: number) {
        const setValue = (key: string, value: unknown) => this.changeItems(items => items[index] = EditorItem.with(item, key, value));
        return html`<div class="details">${this.renderDetails(item, setValue)}</div>`;
    }

    private renderEditButton(item: EditorItemConfig, name: string, index: number, isOpen: boolean) {
        const label = this.text(isOpen ? 'editor.item.close' : 'editor.item.edit', name);
        return this.renderButton(label, isOpen ? 'mdi:chevron-up' : 'mdi:pencil', () => this.toggleItem(item, index));
    }

    private renderButton(label: string, icon: string, onClick: Action) {
        return html`<ha-icon-button .label=${label} title=${label} @click=${onClick}><ha-icon icon=${icon}></ha-icon></ha-icon-button>`;
    }

    public static override styles: CSSResultGroup = [EditorElement.styles, css`
        .items {
            display: grid;
            gap: 4px;
        }
        .item {
            min-width: 0;
            border: 1px solid var(--divider-color);
            border-radius: 8px;
            background: var(--card-background-color);
        }
        .row {
            display: flex;
            align-items: center;
            min-height: 40px;
        }
        .handle {
            display: grid;
            place-items: center;
            align-self: stretch;
            width: 32px;
            cursor: grab;
            color: var(--secondary-text-color);
            --mdc-icon-size: 20px;
        }
        .name {
            flex: 1;
            min-width: 0;
            line-height: 1.3;
        }
        .name > * {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        ha-icon-button {
            --ha-icon-button-size: 36px;
            --mdc-icon-button-size: 36px;
            --mdc-icon-size: 18px;
            color: var(--secondary-text-color);
        }
        ha-icon-button ha-icon {
            display: flex;
        }
        .details {
            padding: 4px 8px 8px;
        }
    `];
}
