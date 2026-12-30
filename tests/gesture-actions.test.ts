import { html, render } from 'lit';
import { gestureActions } from '../src/directives/gesture-actions';
import { noop } from '../src/types/functions';

// This file must not import './mockup-ha-elements' - it needs the <action-handler> element unregistered at first.
describe('gestureActions', () => {
    let warn: jest.SpyInstance;

    const renderGestures = (container: HTMLElement, hasDoubleTap?: boolean) => {
        render(html`<div .actionHandler=${gestureActions(hasDoubleTap)}></div>`, container);
        return container.querySelector('div')!;
    };

    beforeEach(() => {
        warn = jest.spyOn(console, 'warn').mockImplementation(noop);
    });

    afterEach(() => {
        warn.mockRestore();
        document.body.innerHTML = '';
    });

    // must stay the first test - the element can't be unregistered again
    it('should not fail the render when <action-handler> is not registered and report it once', () => {
        const container = document.createElement('div');

        expect(() => renderGestures(container)).not.toThrow();
        expect(() => renderGestures(container, true)).not.toThrow();

        expect(warn).toHaveBeenCalledTimes(1);
        expect(document.body.querySelector('action-handler')).toBeNull();
    });

    describe('with <action-handler> registered', () => {
        const bind = jest.fn();
        const earlyContainer = document.createElement('div');
        let earlyElement: HTMLElement;

        beforeAll(() => {
            const earlyWarn = jest.spyOn(console, 'warn').mockImplementation(noop);
            earlyElement = renderGestures(earlyContainer);
            earlyWarn.mockRestore();

            customElements.define('action-handler', class extends HTMLElement {
                public bind = bind;
            });
        });

        beforeEach(() => {
            bind.mockClear();
        });

        it('should bind tap and hold', () => {
            const element = renderGestures(document.createElement('div'));

            expect(bind).toHaveBeenCalledWith(element, { hasTap: true, hasHold: true, hasDoubleClick: false });
            expect(warn).not.toHaveBeenCalled();
        });

        it('should bind the double tap when requested', () => {
            const element = renderGestures(document.createElement('div'), true);

            expect(bind).toHaveBeenCalledWith(element, { hasTap: true, hasHold: true, hasDoubleClick: true });
        });

        it('should bind an element rendered before the registration by its next render', () => {
            expect(renderGestures(earlyContainer)).toBe(earlyElement);
            expect(bind).toHaveBeenCalledWith(earlyElement, { hasTap: true, hasHold: true, hasDoubleClick: false });
        });
    });
});
