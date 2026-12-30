import { noChange } from 'lit';
import { ConsoleLogger } from '../core/console-logger';
import { actionHandler } from '../ha/panels/lovelace/common/directives/action-handler-directive';

const log = new ConsoleLogger('GestureActions');

/** Tag of the global element of Home Assistant that recognizes the gestures. */
const handlerElementName = 'action-handler';

let isMissingHandlerReported = false;

/**
 * Tap and hold (optionally double tap) on the element through the `actionHandler()` directive of Home Assistant.
 * The element fires the `action` event - listen to it in the same template (`@action=`).
 *
 * The directive needs the global `<action-handler>` element, which Home Assistant registers with its dashboards
 * (the same in HA 2026.5.2 - 2026.12). Where it is not registered, the gestures are not bound (console warning)
 * instead of failing the render; they are bound by the first render after the element is registered.
 *
 * Usage: html`<div @action=${this.handleAction} .actionHandler=${gestureActions()}>...</div>`
 * @param hasDoubleTap Whether the double tap is recognized too (delays the tap).
 */
export const gestureActions = (hasDoubleTap = false) => {
    if (!customElements.get(handlerElementName)) {
        if (!isMissingHandlerReported) {
            isMissingHandlerReported = true;
            log.warn(`Home Assistant element <${handlerElementName}> is not registered - tap and hold will not work.`);
        }
        return noChange;
    }

    return actionHandler({
        hasTap: true,
        hasHold: true,
        hasDoubleClick: hasDoubleTap
    });
};
