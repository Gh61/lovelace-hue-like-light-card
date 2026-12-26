import { html, nothing, render } from 'lit';
import { AsyncDirective, directive } from 'lit/async-directive.js';
import { keyed } from '../src/directives/keyed';

describe('keyed', () => {
    let connected: number;
    const probe = directive(class extends AsyncDirective {
        private _counted = false;
        public override render() {
            if (!this._counted) {
                this._counted = true;
                connected++;
            }
            return nothing;
        }
        protected override disconnected() {
            connected--;
        }
    });

    let container: HTMLElement;
    const renderKey = (key: number, text = '') => {
        render(keyed(key, html`<p ${probe()}>${text}</p>`), container);
        return container.querySelector('p')!;
    };

    beforeEach(() => {
        connected = 0;
        container = document.createElement('div');
    });

    it('should keep the elements and update them when the key is the same', () => {
        const first = renderKey(1, 'a');

        expect(renderKey(1, 'b')).toBe(first);
        expect(first.textContent).toBe('b');
        expect(connected).toBe(1);
    });

    it('should render new elements when the key changes', () => {
        const first = renderKey(1);

        expect(renderKey(2)).not.toBe(first);
        expect(container.querySelectorAll('p')).toHaveLength(1);
    });

    // the reason for the own directive - see https://github.com/lit/lit/issues/5412
    it('should disconnect the directives of the replaced content', () => {
        for (let key = 1; key <= 5; key++) {
            renderKey(key);
        }

        expect(connected).toBe(1);
    });
});
