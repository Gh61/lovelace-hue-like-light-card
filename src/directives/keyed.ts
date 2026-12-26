import { ChildPart, nothing } from 'lit';
import { clearPart, setCommittedValue } from 'lit/directive-helpers.js';
import { Directive, directive, DirectiveParameters } from 'lit/directive.js';

/**
 * Copy of Lit's `keyed` directive that also disconnects the replaced content.
 */
class KeyedDirective extends Directive {
    private _key: unknown = nothing;

    public override render(key: unknown, value: unknown) {
        this._key = key;
        return value;
    }

    public override update(part: ChildPart, [key, value]: DirectiveParameters<this>) {
        if (key !== this._key) {
            clearPart(part); // the only difference from Lit - must be called while the previous value is still committed
            setCommittedValue(part); // forces the commit of the new value, even for the same template
            this._key = key;
        }
        return value;
    }
}

/**
 * Renders the value into new elements whenever the key changes, the previous content is removed and its directives disconnected.
 *
 * Lit's own `keyed` (lit 3.3.3) never disconnects the directives of the replaced content, so the whole content stays in memory:
 * https://github.com/lit/lit/issues/5412
 * Once lit is updated to a version with the fix, remove this file (with its test and the mentions in `docs/`) and import
 * `keyed` from `lit/directives/keyed.js`.
 */
export const keyed = directive(KeyedDirective);
