import { css, CSSResultGroup, nothing, PropertyValues, unsafeCSS } from 'lit';
import { html } from 'lit/static-html.js';
import { customElement } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { ElementHeight } from '../core/element-height';
import { Consts } from '../types/consts';
import { HueDialog, HueDialogParams } from './dialog';

/**
 * The Hue screen drawn on the page instead of in a dialog, for the preview in the visual editor.
 * The light detail has no level in the browser history, it belongs to the dialog of the editor.
 */
@customElement(HueScreenPreview.ElementName)
export class HueScreenPreview extends HueDialog {
    public static override readonly ElementName = 'hue-screen-preview' + Consts.ElementPostfix;

    private static _lastHeight = 0;

    private _params?: HueDialogParams;
    private readonly _surfaceHeight = new ElementHeight(() => this.updateLastHeight());
    private readonly _backdrop = HueDialog.createBackdrop();

    public set params(params: HueDialogParams) {
        if (this._params !== params) {
            this._params = params;
            this.showPreview();
        }
    }

    public override connectedCallback(): void {
        super.connectedCallback();
        this.showPreview();
    }

    /** HA creates a new preview for every change of the config, the page would jump until the new one is loaded. */
    public static renderPlaceholder(): unknown {
        return html`<div style=${styleMap({ height: `${HueScreenPreview._lastHeight}px` })}></div>`;
    }

    private updateLastHeight(): void {
        const surface = this.renderRoot.querySelector('.surface');
        HueScreenPreview._lastHeight = surface ? this._surfaceHeight.get(surface) : 0;
    }

    /** A disconnected preview has released everything and has no height. */
    protected override shouldUpdate(): boolean {
        return this.isConnected;
    }

    protected override updated(changedProps: PropertyValues): void {
        super.updated(changedProps);
        this.updateLastHeight();
    }

    public override disconnectedCallback(): void {
        this._surfaceHeight.stop();
        super.disconnectedCallback();
    }

    private showPreview(): void {
        // everything is released when the element is disconnected
        if (!this._params || !this.isConnected)
            return;

        this.show(this._params);
        this.updateComplete.then(() => {
            const surface = this.renderRoot.querySelector<HTMLElement>('.surface');
            if (this.isConnected && surface) {
                this.createLightDetail(surface);
                this.updateStylesInner(true);
            }
        });
    }

    protected override enterDetailLevel(): void { }

    protected override leaveDetailLevel(): void {
        this.hideLightDetailInternal();
    }

    protected override renderCloseButton(): unknown {
        return nothing;
    }

    protected override renderFrame(header: unknown, content: unknown): unknown {
        return html`<div class="surface">${this._backdrop}${header}${content}</div>`;
    }

    public static override get styles(): CSSResultGroup {
        return [
            HueDialog.styles,
            css`
    /* the color of the card around the preview, the dialog isn't inside of the card */
    :host {
        --hue-default-text-color: initial;
        /* the preview isn't at the edge of the screen */
        --safe-area-inset-top: 0px;
        --safe-area-inset-bottom: 0px;
    }
    /* same as the surface of ha-dialog */
    .surface {
        position: relative;
        isolation: isolate;
        overflow: hidden;
        border-radius: ${unsafeCSS(Consts.DialogBorderRadiusVar)};
        background: var(--ha-dialog-surface-background, var(--card-background-color, var(--ha-color-surface-default)));
        box-shadow: var(--dialog-box-shadow, var(--wa-shadow-l));
        color: ${unsafeCSS(Consts.ThemePrimaryTextColorVar)};
    }
    .content {
        position: relative;
        padding: var(--ha-space-6) ${HueDialog.haPadding}px ${HueDialog.bottomPadding}px;
    }
    `];
    }
}
