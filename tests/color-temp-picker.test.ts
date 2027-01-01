import { HueColorTempPicker } from '../src/controls/color-temp-picker';
import { HueColorTempPickerMultiMarker } from '../src/controls/color-temp-picker.marker';
import { Point } from '../src/types/point';

describe('HueTempPicker', () => {
    describe('getRadius', () => {
        const originalResizeObserver = globalThis.ResizeObserver;
        afterEach(() => {
            globalThis.ResizeObserver = originalResizeObserver;
        });

        const createPicker = () => {
            const picker = new HueColorTempPicker();
            const canvas = { clientWidth: 200 };
            picker['_canvas'] = canvas as HTMLDivElement;
            return { picker, canvas };
        };

        it('should be measured only after a resize', () => {
            globalThis.ResizeObserver = class { } as unknown as typeof ResizeObserver;
            const { picker, canvas } = createPicker();
            expect(picker.getRadius()).toBe(100);

            canvas.clientWidth = 300;
            expect(picker.getRadius()).toBe(100);

            picker['onResize']();
            expect(picker.getRadius()).toBe(150);
        });

        it('should be measured every time without ResizeObserver support', () => {
            globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver;
            const { picker, canvas } = createPicker();
            expect(picker.getRadius()).toBe(100);

            canvas.clientWidth = 300;
            expect(picker.getRadius()).toBe(150);
        });
    });

    describe('setTempRange', () => {
        const createPicker = () => {
            const picker = new HueColorTempPicker();
            picker.mode = 'temp';
            picker.setTempRange(2000, 6535);
            return picker;
        };
        const addMarker = (picker: HueColorTempPicker, temp: number) => {
            const marker = picker.addMarker();
            marker.temp = temp;
            return marker;
        };
        const getExpectedY = (picker: HueColorTempPicker, temp: number) =>
            picker.getCoordinatesAndTemp(temp, picker.getRadius()).position.Y + picker.getRadius();

        it('should move the markers to the position of their temperature', () => {
            const picker = createPicker();
            const markers = [addMarker(picker, 2915), addMarker(picker, 5000)];
            const oldY = markers.map(m => m.position.Y);

            picker.setTempRange(1000, 6535);

            markers.forEach((m, i) => {
                expect(m.position.Y).not.toBe(oldY[i]);
                expect(m.position.Y).toBe(getExpectedY(picker, m.temp));
            });
            expect(markers.map(m => m.temp)).toStrictEqual([2915, 5000]);
        });

        it('should not move the dragged marker and markers with color', () => {
            const picker = createPicker();
            const dragged = addMarker(picker, 2915);
            dragged.isDrag = true;
            const colored = picker.addMarker();
            colored.color = '#ff0000';
            const positions = [dragged.position, colored.position];

            picker.setTempRange(1000, 6535);

            expect([dragged.position, colored.position]).toStrictEqual(positions);
        });

        it.each([
            { name: 'marker', isMerged: false },
            { name: 'merged marker', isMerged: true }
        ])('should move the $name pressed during the change when it is released', ({ isMerged }) => {
            const picker = createPicker();
            const markers = [addMarker(picker, 2915), addMarker(picker, 2915)];
            const pressed = isMerged ? picker.mergeMarkers(markers[0], markers[1]) : markers[0];
            pressed.isDrag = true;

            picker.setTempRange(1000, 6535);
            pressed['onDragEnd']();

            [pressed, ...markers].forEach(m => {
                expect(Math.abs(m.position.Y - getExpectedY(picker, 2915))).toBeLessThanOrEqual(1);
            });
        });

        it('should keep merged markers together', () => {
            const picker = createPicker();
            const markers = [addMarker(picker, 2915), addMarker(picker, 2915)];
            const merged = picker.mergeMarkers(markers[0], markers[1]);
            const oldY = merged.position.Y;

            picker.setTempRange(1000, 6535);

            expect(merged.position.Y).not.toBe(oldY);
            markers.forEach(m => {
                expect(m.position.getDistance(merged.position)).toBeLessThanOrEqual(1);
                expect(picker.shouldUnmergeMarker(m)).toBe(false);
            });
        });
    });

    describe('merging', () => {
        const createPicker = (...temps: number[]) => {
            const picker = new HueColorTempPicker();
            picker.setTempRange(2000, 6535);
            const markers = temps.map(temp => {
                const marker = picker.addMarker();
                marker.temp = temp;
                return marker;
            });
            return { picker, markers };
        };
        /** @returns names of the markers in every group shown in the picker, the active one is the last. */
        const getGroups = (picker: HueColorTempPicker) =>
            picker['_markers'].map(m => m instanceof HueColorTempPickerMultiMarker ? m.markers : [m]);

        it.each([
            { mode: 'color' as const, temps: [2700, 2700, 2700, 2700, 2700] },
            { mode: 'temp' as const, temps: [2700, 2700, 2700, 2700, 2700] },
            { mode: 'color' as const, temps: [2700, 2701, 2702, 2703, 2704] }
        ])('should merge all markers with the temperature $temps in the $mode mode of the picker', ({ mode, temps }) => {
            const { picker, markers } = createPicker(...temps);
            picker.mode = mode;
            markers[4].setActive(false);

            picker.tryMergeMarkers();

            expect(getGroups(picker).map(g => g.length)).toStrictEqual([4, 1]);
            expect(picker['_markers'].map(m => m.mode)).toStrictEqual(['temp', 'temp']);
        });

        it('should keep the values of the merged markers in another mode of the picker', () => {
            const { picker, markers } = createPicker(2700, 2702);
            picker.mode = 'color';

            const merged = picker.mergeMarkers(markers[0], markers[1]);

            [merged, ...markers].forEach(m => {
                expect(m.mode).toBe('temp');
                expect(m.temp).toBe(2700);
                expect(m.color.toString()).toBe(markers[0].color.toString());
            });
        });

        it('should take only the selected marker out of the group and return the previous one', () => {
            const { picker, markers } = createPicker(2700, 2700, 2700, 2700);
            const [a, b, c, d] = markers;
            // the same as the light detail does
            picker.addEventListener('activemarkers-change', () => picker.tryMergeMarkers());

            a.setActive(false);
            expect(picker.getActiveMarkers()).toStrictEqual([a]);
            expect(getGroups(picker).map(g => new Set(g))).toStrictEqual([new Set([b, c, d]), new Set([a])]);

            b.setActive(false);
            expect(picker.getActiveMarkers()).toStrictEqual([b]);
            expect(getGroups(picker).map(g => new Set(g))).toStrictEqual([new Set([a, c, d]), new Set([b])]);
        });

        it('should not merge a changed marker into the active one', () => {
            const { picker, markers } = createPicker(2700, 5000);
            markers[0].setActive(false);

            markers[1].temp = 2700;
            picker.tryMergeMarkers(markers[1]);

            expect(picker.getActiveMarkers()).toStrictEqual([markers[0]]);
            expect(getGroups(picker).length).toBe(2);
        });

        it('should return a horizontally moved marker to the others with the same temperature', () => {
            const { picker, markers } = createPicker(2700, 2700, 5000);
            picker.mode = 'temp';
            const position = markers[0].position;
            markers[1].position = new Point(position.X + 60, position.Y);

            picker.tryMergeMarkers();

            expect(getGroups(picker).map(g => g.length)).toStrictEqual([2, 1]);
            expect(markers[1].position).toStrictEqual(position);
        });

        it('should keep all markers when the active group of two is split', () => {
            const { picker, markers } = createPicker(2700, 2700, 5000, 5000);
            picker.addEventListener('activemarkers-change', () => picker.tryMergeMarkers());
            const group = picker.mergeMarkers(markers[0], markers[1]);
            group.setActive(false);

            markers[0].temp = 5000;
            picker.unmergeMarker(markers[0]);

            expect(picker.getActiveMarkers()).toStrictEqual([markers[1]]);
            expect(getGroups(picker).map(g => new Set(g))).toStrictEqual([new Set([markers[0], markers[2], markers[3]]), new Set([markers[1]])]);
        });

        it('should merge colors only when they are at the same place', () => {
            const picker = new HueColorTempPicker();
            const [a, b] = [picker.addMarker(), picker.addMarker()];
            picker.addMarker().isOff = true;
            a.position = new Point(a.position.X - 60, a.position.Y);
            b.position = new Point(b.position.X + 60, a.position.Y);

            picker.tryMergeMarkers();

            expect(getGroups(picker).length).toBe(3);
        });

        it.each([
            { action: 'click', isMoved: false },
            { action: 'drag', isMoved: true }
        ])('should fire the change of the group after a $action: $isMoved', ({ isMoved }) => {
            const { picker, markers } = createPicker(2700, 2750, 5000);
            picker['_canvas'] = { offsetLeft: 0, offsetTop: 0 } as HTMLDivElement;
            const onChange = jest.fn();
            picker.addEventListener('change', onChange);
            const group = picker.mergeMarkers(markers[0], markers[1]);

            group['onDragStart'](new MouseEvent('mousedown'));
            if (isMoved) {
                group['onDrag'](new MouseEvent('mousemove', { clientX: 50 }));
            }
            group['onDragEnd']();

            expect(onChange).toHaveBeenCalledTimes(isMoved ? 2 : 0);
        });

        it('should not select the others by a click on the active marker', () => {
            const { picker, markers } = createPicker(2700, 2700);
            picker['_canvas'] = { offsetLeft: 0, offsetTop: 0 } as HTMLDivElement;
            markers[0].setActive(false);

            markers[0]['onDragStart'](new MouseEvent('mousedown'));
            markers[0]['onDragEnd']();

            expect(picker.getActiveMarkers()).toStrictEqual([markers[0]]);
        });

        it('should select everything at the place of a clicked marker', () => {
            const { picker, markers } = createPicker(2700, 2700, 2700);
            picker['_canvas'] = { offsetLeft: 0, offsetTop: 0 } as HTMLDivElement;
            markers[0].setActive(false);
            picker.tryMergeMarkers();
            const group = picker['_markers'][0];

            group['onDragStart'](new MouseEvent('mousedown'));
            group['onDragEnd']();

            expect(new Set(picker.getActiveMarkers())).toStrictEqual(new Set(markers));
            expect(getGroups(picker).length).toBe(1);
        });
    });

    describe('resize', () => {
        it('should keep the relative position of a temperature', () => {
            const picker = new HueColorTempPicker();
            const canvas = { clientWidth: 400 };
            picker['_canvas'] = canvas as HTMLDivElement;
            picker['onResize']();
            const marker = picker.addMarker();
            marker.temp = 2700;
            expect(marker.position.X).toBe(200);

            canvas.clientWidth = 300;
            picker['onResize']();

            expect(marker.position.X).toBe(150);
        });
    });

    it('should match kelvin and position', () => {

        const picker = new HueColorTempPicker();
        picker.mode = 'temp';
        picker.setTempRange(2020, 6451);

        const x = 0;
        const radius = 950;
        const increment = 10;
        for (let y = -radius; y <= radius; y += increment) {
            const data = picker.getColorAndValue(x, y, radius);

            expect(data).not.toBeNull();
            expect(data).toHaveProperty('kelvin');

            if ('kelvin' in data!) {
                const coords = picker.getCoordinatesAndTemp(data.kelvin, radius);
                const diff = Math.abs(coords.position.Y - y);
                expect(diff).toBeLessThanOrEqual(1); // 1 px tolerance
                expect(coords.position.X).toBe(0);
            }
        }
    });

    it('should match color and position', () => {

        const picker = new HueColorTempPicker();
        picker.mode = 'color';

        const radius = 777;
        const increment = 7;
        const maxDiff = 0.005 * radius;
        for (let x = -radius; x <= radius; x += increment) {
            for (let y = -radius; y <= radius; y += increment) {
                const data = picker.getColorAndValue(x, y, radius);

                if (!data)
                    continue;

                expect(data).toHaveProperty('hsv');

                if ('hsv' in data) {
                    const [hue, saturation] = data.hsv;

                    const coords = picker.getCoordinatesAndColor(hue, saturation, radius);
                    const yDiff = Math.abs(coords.position.Y - y);
                    const xDiff = Math.abs(coords.position.X - x);

                    // the coordinates may not be the same, because we are cutting everthing over saturation 1 (previous possible value was 1.0003)
                    expect(yDiff).toBeLessThan(maxDiff);
                    expect(xDiff).toBeLessThan(maxDiff);
                }
            }
        }
    });
});