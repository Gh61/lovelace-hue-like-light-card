import { HueLikeLightCardConfig } from '../src/types/config';
import { SceneProvider } from '../src/types/types-config';

const presetsJson = {
    categories: [{ id: 'c1', name: 'Hue' }],
    presets: [
        { id: 'p1', categoryId: 'c1', name: 'Savanna sunset', img: 'p1.png', bri: 200, lights: [{ x: 0.5, y: 0.4 }] },
        { id: 'p2', categoryId: 'c1', name: 'Arctic aurora', img: 'p2.png', bri: 150, lights: [{ x: 0.2, y: 0.3 }] }
    ]
};

/** Mocks fetch and clears the presets shared by the configs (each test loads them again). */
function mockPresetsFetch(response: { status: number, json?: unknown }) {
    const fetchMock = jest.fn(() => Promise.resolve({ ok: response.status === 200, status: response.status, json: () => Promise.resolve(response.json) }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    (HueLikeLightCardConfig as unknown as { _sharedPresets: unknown })._sharedPresets = null;
    return fetchMock;
}

describe('Config presets', () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it('should load the presets also for a config that needs no init', async () => {
        mockPresetsFetch({ status: 200, json: presetsJson });
        const config = new HueLikeLightCardConfig({
            entities: ['light.a', 'light.b'],
            scenes: ['scene.one'],
            sceneProvider: [SceneProvider.HaScenes, SceneProvider.ScenePresets]
        });
        expect(config.isInitialized).toBe(true);

        await config.ensurePresetsLoaded();

        expect(config.presets.map(p => p.preset.name)).toStrictEqual(['Savanna sunset', 'Arctic aurora']);
        expect(config.presets[0].categoryName).toBe('Hue');
    });

    it('should load the JSON once for all configs', async () => {
        const fetchMock = mockPresetsFetch({ status: 200, json: presetsJson });
        const plain = { area: 'living_room', sceneProvider: [SceneProvider.ScenePresets] };

        const first = new HueLikeLightCardConfig(plain);
        await first.ensurePresetsLoaded();
        // a card created again by HA gets a new config
        const second = new HueLikeLightCardConfig(plain);
        await second.ensurePresetsLoaded();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(second.presets).toHaveLength(2);
    });

    it('should not load anything without the Scene Presets provider', async () => {
        const fetchMock = mockPresetsFetch({ status: 200, json: presetsJson });
        const config = new HueLikeLightCardConfig({ entity: 'light.a' });

        await config.ensurePresetsLoaded();

        expect(fetchMock).not.toHaveBeenCalled();
        expect(config.presets).toHaveLength(0);
    });

    it('should have no presets when the addon is not installed', async () => {
        const fetchMock = mockPresetsFetch({ status: 404 });
        const config = new HueLikeLightCardConfig({ entity: 'light.a', sceneProvider: [SceneProvider.ScenePresets] });

        await config.ensurePresetsLoaded();
        await new HueLikeLightCardConfig({ entity: 'light.a', sceneProvider: [SceneProvider.ScenePresets] }).ensurePresetsLoaded();

        expect(config.presets).toHaveLength(0);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should load the presets of an existing config again when the loading failed', async () => {
        const plain = { area: 'living_room', sceneProvider: [SceneProvider.ScenePresets] };
        const fetchMock = mockPresetsFetch({ status: 200, json: presetsJson });
        fetchMock.mockRejectedValueOnce(new Error('offline'));

        // cards created together share the failed loading
        const first = new HueLikeLightCardConfig(plain);
        const second = new HueLikeLightCardConfig(plain);
        await new Promise(resolve => setTimeout(resolve));
        expect(first.presets).toHaveLength(0);
        expect(second.presets).toHaveLength(0);

        // opening of the Hue screen
        await first.ensurePresetsLoaded();
        await second.ensurePresetsLoaded();

        expect(first.presets).toHaveLength(2);
        expect(second.presets).toHaveLength(2);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should load the JSON again for the next config when the loading failed', async () => {
        const plain = { entity: 'light.a', sceneProvider: [SceneProvider.ScenePresets] };
        const fetchMock = mockPresetsFetch({ status: 200, json: presetsJson });
        fetchMock.mockRejectedValueOnce(new Error('offline'));
        fetchMock.mockResolvedValueOnce({ ok: false, status: 503, json: () => Promise.resolve(undefined) });

        for (const expected of [0, 0, 2]) {
            const config = new HueLikeLightCardConfig(plain);
            await config.ensurePresetsLoaded();
            expect(config.presets).toHaveLength(expected);
        }
        expect(fetchMock).toHaveBeenCalledTimes(3);
    });
});
