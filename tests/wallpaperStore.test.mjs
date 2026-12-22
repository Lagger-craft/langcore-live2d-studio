import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WALLPAPER_STORAGE_KEY,
  parseStoredWallpaper,
  readStoredWallpaper,
  writeStoredWallpaperId,
  wallpaperLabel,
} from '../src/wallpapers/wallpaperStore.ts';

const KNOWN = [
  { id: 'estudio-mago', url: './assets/estudio-mago-hash.webp' },
  { id: 'playa', url: './assets/playa-hash.jpg' },
];

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    _map: map,
  };
}

test('parseStoredWallpaper resolves a stored id against the known wallpaper list', () => {
  const parsed = parseStoredWallpaper(JSON.stringify({ id: 'playa' }), KNOWN);
  assert.deepEqual(parsed, { id: 'playa', url: './assets/playa-hash.jpg' });
});

test('parseStoredWallpaper ignores stale ids of removed wallpapers', () => {
  assert.equal(parseStoredWallpaper(JSON.stringify({ id: 'deleted-room' }), KNOWN), null);
});

test('parseStoredWallpaper rejects malformed and non-string payloads', () => {
  assert.equal(parseStoredWallpaper('not json', KNOWN), null);
  assert.equal(parseStoredWallpaper(JSON.stringify('playa'), KNOWN), null);
  assert.equal(parseStoredWallpaper(JSON.stringify({ id: 42 }), KNOWN), null);
  assert.equal(parseStoredWallpaper(null, KNOWN), null);
});

test('readStoredWallpaper reads the selection through storage', () => {
  const storage = fakeStorage({ [WALLPAPER_STORAGE_KEY]: JSON.stringify({ id: 'estudio-mago' }) });
  assert.deepEqual(readStoredWallpaper(KNOWN, storage), {
    id: 'estudio-mago',
    url: './assets/estudio-mago-hash.webp',
  });
});

test('readStoredWallpaper returns null on unavailable or broken storage', () => {
  assert.equal(readStoredWallpaper(KNOWN, null), null);
  const broken = { getItem: () => { throw new Error('blocked'); }, setItem() {}, removeItem() {} };
  assert.equal(readStoredWallpaper(KNOWN, broken), null);
});

test('writeStoredWallpaperId stores an id and clears with null', () => {
  const storage = fakeStorage();
  writeStoredWallpaperId('playa', storage);
  assert.deepEqual(JSON.parse(storage.getItem(WALLPAPER_STORAGE_KEY)), { id: 'playa' });
  writeStoredWallpaperId(null, storage);
  assert.equal(storage.getItem(WALLPAPER_STORAGE_KEY), null);
});

test('writeStoredWallpaperId survives quota errors silently', () => {
  const failing = {
    getItem: () => null,
    setItem: () => { throw new Error('quota'); },
    removeItem: () => { throw new Error('quota'); },
  };
  assert.doesNotThrow(() => writeStoredWallpaperId('playa', failing));
  assert.doesNotThrow(() => writeStoredWallpaperId(null, failing));
});

test('wallpaperLabel turns ids into readable labels', () => {
  assert.equal(wallpaperLabel('estudio-mago'), 'Estudio mago');
  assert.equal(wallpaperLabel('night_city'), 'Night city');
});
