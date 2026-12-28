import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultPersona,
  normalizePersona,
  sanitizePersonaName,
  isStressPersonActive,
  getStressPersonLabel,
} from '../src/characters/customPersona.js';

test('custom persona sanitizes names, validates photo data URLs, and resolves stress person label', () => {
  const base = defaultPersona();
  assert.equal(base.stressPerson.enabled, false);
  assert.equal(isStressPersonActive(base), false);
  assert.equal(getStressPersonLabel(base, 'es'), 'EL JEFE');
  assert.equal(getStressPersonLabel(base, 'en'), 'THE BOSS');

  const cleaned = normalizePersona({
    player: {
      name: '   Diego   Dev   SuperLongNameBeyondLimit   ',
      photoDataUrl: 'data:image/jpeg;base64,AAAA',
    },
    stressPerson: {
      enabled: true,
      name: '  Mi   Ex Jefe  ',
      photoDataUrl: 'javascript:alert(1)',
    },
  });

  assert.equal(cleaned.player.name, 'Diego Dev SuperLongN');
  assert.equal(cleaned.player.photoDataUrl, 'data:image/jpeg;base64,AAAA');
  assert.equal(cleaned.stressPerson.name, 'Mi Ex Jefe');
  assert.equal(cleaned.stressPerson.photoDataUrl, null);
  assert.equal(isStressPersonActive(cleaned), true);
  assert.equal(getStressPersonLabel(cleaned, 'es'), 'Mi Ex Jefe');
  assert.equal(sanitizePersonaName('   ', 'Fallback'), 'Fallback');
});
