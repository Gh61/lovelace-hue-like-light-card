import { HueColorTempPicker } from '../src/controls/color-temp-picker';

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