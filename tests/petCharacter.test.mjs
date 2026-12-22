import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveInitialCharacter } from '../src/petCharacter.ts';

const packs = [{ id: 'seria' }, { id: 'lop-demon-maid' }];
const findPack = (id) => packs.find((p) => p.id === id);

test('no character param uses the default pack', () => {
  assert.deepEqual(resolveInitialCharacter(null, findPack, 'seria'), {
    id: 'seria',
    requested: null,
    missing: false,
  });
});

test('a known character param selects that pack', () => {
  assert.deepEqual(resolveInitialCharacter('lop-demon-maid', findPack, 'seria'), {
    id: 'lop-demon-maid',
    requested: 'lop-demon-maid',
    missing: false,
  });
});

test('an unknown character falls back to the default and is reported missing', () => {
  assert.deepEqual(resolveInitialCharacter('lop-demonmaid', findPack, 'seria'), {
    id: 'seria',
    requested: 'lop-demonmaid',
    missing: true,
  });
});

test('an empty character param is treated as no request', () => {
  assert.deepEqual(resolveInitialCharacter('', findPack, 'seria'), {
    id: 'seria',
    requested: null,
    missing: false,
  });
});

test('a whitespace-only character param is treated as no request', () => {
  assert.deepEqual(resolveInitialCharacter('   ', findPack, 'seria'), {
    id: 'seria',
    requested: null,
    missing: false,
  });
});

test('surrounding whitespace around a known id is ignored', () => {
  assert.deepEqual(resolveInitialCharacter('  seria ', findPack, 'seria'), {
    id: 'seria',
    requested: 'seria',
    missing: false,
  });
});
