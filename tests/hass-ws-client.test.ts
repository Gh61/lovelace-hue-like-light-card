import { HassWsClient } from '../src/core/hass-ws-client';

describe('HassWsClient', () => {
    it.each([
        ['Předchodba', 'predchodba'],
        ['Living  Room - 1', 'living_room_1'],
        ["Kids' room", 'kids_room'],
        ['Obývák (dole)', 'obyvak_dole'],
        ['Łazienka', 'lazienka'],
        ['Phòng ngủ', 'phong_ngu'],
        ['Obývák'.normalize('NFD'), 'obyvak']
    ])('should create the same id from the name %s as Home Assistant', (name, id) => {
        expect(HassWsClient.slugify(name)).toBe(id);
    });

    it.each(['living_room', 'living_room_2', '1_patro', '5e2b9c0d7f1a4b3c8d6e5f4a3b2c1d0e'])('should keep the id %s', id => {
        expect(HassWsClient.slugify(id)).toBe(id);
    });
});
