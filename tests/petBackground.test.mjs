import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PET_BACKGROUND_STORAGE_KEY,
  PET_BACKGROUND_STYLES,
  MAX_IMAGE_DATA_URL_CHARS,
  parseStoredPetBackground,
  serializePetBackground,
  readStoredPetBackground,
  writeStoredPetBackground,
  petBackgroundLayer,
  targetImageSize,
} from '../src/petBackground.ts';

const WALLPAPER_IDS = ['estudio-mago', 'playa'];
const IMAGE_DATA_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    _map: map,
  };
}

test('parseStoredPetBackground accepts every shipped style', () => {
  for (const style of PET_BACKGROUND_STYLES) {
    const parsed = parseStoredPetBackground(
      JSON.stringify({ kind: 'style', style }),
      WALLPAPER_IDS,
    );
    assert.deepEqual(parsed, { kind: 'style', style });
  }
});

test('parseStoredPetBackground rejects unknown or mistyped styles', () => {
  assert.equal(parseStoredPetBackground(JSON.stringify({ kind: 'style', style: 'cozy' }), []), null);
  assert.equal(parseStoredPetBackground(JSON.stringify({ kind: 'style', style: 42 }), []), null);
  assert.equal(parseStoredPetBackground(JSON.stringify({ kind: 'style' }), []), null);
});

test('parseStoredPetBackground resolves a wallpaper id against the known list', () => {
  assert.deepEqual(parseStoredPetBackground(JSON.stringify({ kind: 'wallpaper', id: 'playa' }), WALLPAPER_IDS), {
    kind: 'wallpaper',
    id: 'playa',
  });
  assert.equal(
    parseStoredPetBackground(JSON.stringify({ kind: 'wallpaper', id: 'deleted-room' }), WALLPAPER_IDS),
    null,
  );
});

test('parseStoredPetBackground accepts image payloads and rejects other data URLs', () => {
  assert.deepEqual(parseStoredPetBackground(JSON.stringify({ kind: 'image', dataUrl: IMAGE_DATA_URL }), []), {
    kind: 'image',
    dataUrl: IMAGE_DATA_URL,
  });
  assert.equal(
    parseStoredPetBackground(JSON.stringify({ kind: 'image', dataUrl: 'data:text/plain,hi' }), []),
    null,
  );
  const oversize = `data:image/jpeg;base64,${'A'.repeat(MAX_IMAGE_DATA_URL_CHARS)}`;
  assert.equal(parseStoredPetBackground(JSON.stringify({ kind: 'image', dataUrl: oversize }), []), null);
});

test('parseStoredPetBackground rejects malformed and non-object payloads', () => {
  assert.equal(parseStoredPetBackground('not json', WALLPAPER_IDS), null);
  assert.equal(parseStoredPetBackground(JSON.stringify('studio'), WALLPAPER_IDS), null);
  assert.equal(parseStoredPetBackground(JSON.stringify({ kind: 'nope' }), WALLPAPER_IDS), null);
  assert.equal(parseStoredPetBackground(JSON.stringify(null), WALLPAPER_IDS), null);
  assert.equal(parseStoredPetBackground(null, WALLPAPER_IDS), null);
  assert.equal(parseStoredPetBackground(undefined, WALLPAPER_IDS), null);
});

test('serialize/parse round-trips every choice kind', () => {
  const choices = [
    { kind: 'style', style: 'studio' },
    { kind: 'wallpaper', id: 'estudio-mago' },
    { kind: 'image', dataUrl: IMAGE_DATA_URL },
  ];
  for (const choice of choices) {
    assert.deepEqual(parseStoredPetBackground(serializePetBackground(choice), WALLPAPER_IDS), choice);
  }
});

test('write/read persist and clear the choice through a Storage', () => {
  const storage = fakeStorage();
  const choice = { kind: 'wallpaper', id: 'playa' };
  writeStoredPetBackground(choice, storage);
  assert.deepEqual(readStoredPetBackground(WALLPAPER_IDS, storage), choice);
  assert.equal(storage._map.has(PET_BACKGROUND_STORAGE_KEY), true);

  writeStoredPetBackground(null, storage);
  assert.equal(storage._map.has(PET_BACKGROUND_STORAGE_KEY), false);
  assert.equal(readStoredPetBackground(WALLPAPER_IDS, storage), null);
});

test('read degrades to no choice on stale payloads and throwing storage', () => {
  const stale = fakeStorage({ [PET_BACKGROUND_STORAGE_KEY]: JSON.stringify({ kind: 'wallpaper', id: 'gone' }) });
  assert.equal(readStoredPetBackground(WALLPAPER_IDS, stale), null);

  const hostile = {
    getItem: () => {
      throw new Error('denied');
    },
    setItem: () => {
      throw new Error('quota');
    },
    removeItem: () => {
      throw new Error('denied');
    },
  };
  assert.equal(readStoredPetBackground(WALLPAPER_IDS, hostile), null);
  assert.doesNotThrow(() => writeStoredPetBackground({ kind: 'style', style: 'dark' }, hostile));
});

test('petBackgroundLayer paints nothing for no choice and for transparent', () => {
  const resolve = () => './estudio-mago.webp';
  assert.equal(petBackgroundLayer(null, resolve), null);
  assert.equal(petBackgroundLayer({ kind: 'style', style: 'transparent' }, resolve), null);
});

test('petBackgroundLayer maps the studio styles onto the stage backdrop', () => {
  const resolve = () => null;
  assert.deepEqual(petBackgroundLayer({ kind: 'style', style: 'studio' }, resolve), {
    className: 'studio-stage-grid',
  });
  const dark = petBackgroundLayer({ kind: 'style', style: 'dark' }, resolve);
  assert.match(dark.style.background, /radial-gradient/);
  const chroma = petBackgroundLayer({ kind: 'style', style: 'chroma' }, resolve);
  assert.equal(chroma.style.background, '#00b140');
});

test('petBackgroundLayer resolves wallpapers and custom images to a cover image', () => {
  const resolved = petBackgroundLayer({ kind: 'wallpaper', id: 'playa' }, (id) =>
    id === 'playa' ? './playa-hash.jpg' : null,
  );
  assert.match(resolved.style.backgroundImage, /url\("\.\/playa-hash\.jpg"\)/);
  assert.equal(resolved.style.backgroundSize, 'cover');
  assert.equal(resolved.style.backgroundPosition, 'center');

  const custom = petBackgroundLayer({ kind: 'image', dataUrl: IMAGE_DATA_URL }, () => null);
  assert.match(custom.style.backgroundImage, new RegExp(`url\\("${IMAGE_DATA_URL}"\\)`));

  assert.equal(petBackgroundLayer({ kind: 'wallpaper', id: 'gone' }, () => null), null);
});

test('targetImageSize scales down to the longest side and never scales up', () => {
  assert.deepEqual(targetImageSize(3840, 2160, 1920), { width: 1920, height: 1080 });
  assert.deepEqual(targetImageSize(800, 600, 1920), { width: 800, height: 600 });
  assert.deepEqual(targetImageSize(100, 400, 1920), { width: 100, height: 400 });
  assert.deepEqual(targetImageSize(1920, 1920, 1920), { width: 1920, height: 1920 });
});

test('targetImageSize rejects non-positive or non-finite dimensions', () => {
  assert.deepEqual(targetImageSize(0, 100, 1920), { width: 0, height: 0 });
  assert.deepEqual(targetImageSize(-5, 100, 1920), { width: 0, height: 0 });
  assert.deepEqual(targetImageSize(Number.NaN, 100, 1920), { width: 0, height: 0 });
});
