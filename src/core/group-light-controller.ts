import { HomeAssistant } from '../ha/types';
import { Consts } from '../types/consts';
import { HassLightEntity } from '../types/types-hass';
import { LightController } from './light-controller';
import { LightGroups } from './light-groups';

/**
 * Serves as controller for a light entity that represents a group of lights (Home Assistant light group, Hue room or zone, ...).
 *
 * Home Assistant turns on all members of the group when its brightness or color is changed (`light.turn_on` is the only action for it),
 * so the changes of a partially lit group are sent directly to its lit members.
 * No workaround is needed once Home Assistant has an action that doesn't turn the lights on: https://github.com/home-assistant/architecture/discussions/537
 *
 * Without known members (the integration doesn't provide them, unavailable entity) it works the same as `LightController`.
 */
export class GroupLightController extends LightController {
    /** Target of the changes at the start of the brightness preview - members turned off by the preview (brightness 0) or just turning on must not change it. */
    private _previewTarget: string | string[] | null = null;

    /** Time until the members can still be reported as off, because the whole group was just turned on (0 when it wasn't). */
    private _turningOnUntil = 0;

    public override set hass(value: HomeAssistant) {
        super.hass = value;

        if (this._turningOnUntil && !this.getMembers().some(m => m.state === 'off')) {
            this._turningOnUntil = 0;
        }
    }

    public override turnOn(scene?: string): void {
        this._previewTarget = null;
        this._turningOnUntil = scene ? 0 : Date.now() + Consts.AssumedStateTimeout;
        super.turnOn(scene);
    }

    public override turnOff(): void {
        this._previewTarget = null;
        this._turningOnUntil = 0;
        super.turnOff();
    }

    public override previewBrightnessValue(value: number): void {
        this._previewTarget ??= this.getChangeTarget();
        super.previewBrightnessValue(value);
    }

    public override releaseBrightnessPreview(): void {
        this._previewTarget = null;
        super.releaseBrightnessPreview();
    }

    /**
     * @returns lit members when the group is on, but lit only partially, otherwise the group itself (one command for all lights).
     */
    protected override getChangeTarget(): string | string[] {
        if (this._previewTarget)
            return this._previewTarget;

        // a group that needs all its lights on (`all: true`) is off even with some of them lit - only the whole group can turn it on
        if (this.isOff() || Date.now() < this._turningOnUntil)
            return super.getChangeTarget();

        const members = this.getMembers();
        const litMembers = members.filter(m => m.state === 'on');
        const isPartiallyLit = litMembers.length > 0 && members.some(m => m.state === 'off');

        return isPartiallyLit ? litMembers.map(m => m.entity_id) : super.getChangeTarget();
    }

    /**
     * @returns states of all lights in the group, nested groups are replaced by their members.
     */
    private getMembers(): HassLightEntity[] {
        const groupId = this.getEntityId();
        return LightGroups.expand(groupId, this._hass)
            .filter(id => id !== groupId) // members are not known
            .map(id => this._hass.states[id] as HassLightEntity | undefined)
            .filter(member => member != null);
    }
}
