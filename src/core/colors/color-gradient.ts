import { Color } from './color';

/** Gradient through evenly distributed colors. */
export class ColorGradient {
    private readonly _stops: Color[];

    public constructor(stops: Color[]) {
        this._stops = stops;
    }

    /** @param position 0 (first color) - 1 (last color). */
    public getColor(position: number): Color {
        const scaled = position * (this._stops.length - 1);
        const index = Math.min(Math.floor(scaled), this._stops.length - 2);
        return this._stops[index].mix(this._stops[index + 1], scaled - index);
    }

    /** @returns the given number of colors (at least 2) evenly distributed from the first one to the last one. */
    public getColors(count: number): Color[] {
        return Array.from({ length: count }, (_, i) => this.getColor(i / (count - 1)));
    }
}
