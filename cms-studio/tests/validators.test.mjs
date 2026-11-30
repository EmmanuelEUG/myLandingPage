import test from 'node:test';
import assert from 'node:assert/strict';
import {
  slugify,
  isValidSlug,
  calculateReadingTimeMin,
  validateImageFileCandidate,
  resolveStudioMediaUrl,
  validatePublishReadiness,
} from '../src/domain/validators.ts';

test('slugify normalizes Spanish accents, spacing, and symbols to kebab-case', () => {
  assert.equal(slugify('Cómo diseñamos NasKob 2026!'), 'como-disenamos-naskob-2026');
  assert.equal(slugify('  Arquitectura   Hexagonal --- España '), 'arquitectura-hexagonal-espana');
  assert.equal(slugify('!!!'), '');
});

test('isValidSlug enforces strict lowercase kebab-case', () => {
  assert.equal(isValidSlug('naskob-nasa-2026'), true);
  assert.equal(isValidSlug('a'), true);
  assert.equal(isValidSlug(''), false);
  assert.equal(isValidSlug('UpperCase'), false);
  assert.equal(isValidSlug('-leading'), false);
  assert.equal(isValidSlug('double--dash'), false);
});

test('calculateReadingTimeMin computes reading duration from blocks or markdown', () => {
  const words450 = Array.from({ length: 450 }, () => 'palabra').join(' ');
  assert.equal(
    calculateReadingTimeMin({
      blocks: [
        { type: 'h2', text: 'Sección' },
        { type: 'paragraph', text: words450 },
      ],
      content_markdown: '',
    }),
    3
  );
  assert.equal(
    calculateReadingTimeMin({
      blocks: [],
      content_markdown: Array.from({ length: 201 }, () => 'word').join(' '),
    }),
    2
  );
  assert.equal(calculateReadingTimeMin({ blocks: [], content_markdown: '' }), 1);
});

test('validateImageFileCandidate enforces 5 MB limit, MIME allowlist, and extension match', () => {
  assert.deepEqual(
    validateImageFileCandidate({ name: 'cover.png', type: 'image/png', size: 1024 }),
    { ok: true, error: null }
  );
  assert.deepEqual(
    validateImageFileCandidate({ name: 'photo.JPEG', type: 'image/jpeg', size: 5 * 1024 * 1024 }),
    { ok: true, error: null }
  );

  const empty = validateImageFileCandidate({ name: 'empty.png', type: 'image/png', size: 0 });
  assert.equal(empty.ok, false);

  const huge = validateImageFileCandidate({ name: 'huge.png', type: 'image/png', size: 5 * 1024 * 1024 + 1 });
  assert.equal(huge.ok, false);

  const svg = validateImageFileCandidate({ name: 'vector.svg', type: 'image/svg+xml', size: 512 });
  assert.equal(svg.ok, false);

  const mismatch = validateImageFileCandidate({ name: 'payload.exe', type: 'image/png', size: 512 });
  assert.equal(mismatch.ok, false);
});

test('resolveStudioMediaUrl safely resolves /media paths and rejects unsafe schemes', () => {
  assert.equal(
    resolveStudioMediaUrl('/media/2026/11/abc.png', 'http://localhost:8080/'),
    'http://localhost:8080/media/2026/11/abc.png'
  );
  assert.equal(
    resolveStudioMediaUrl('https://cdn.example.com/pic.webp', 'http://localhost:8080'),
    'https://cdn.example.com/pic.webp'
  );
  assert.equal(resolveStudioMediaUrl('javascript:alert(1)', 'http://localhost:8080'), '');
  assert.equal(resolveStudioMediaUrl('//evil.example/x.png', 'http://localhost:8080'), '');
});

test('validatePublishReadiness requires title, valid slug, and readable content', () => {
  assert.equal(
    validatePublishReadiness({
      title: 'Nuevo Post',
      slug: 'nuevo-post',
      content_markdown: 'Contenido técnico real',
      blocks: [],
    }).ok,
    true
  );
  assert.equal(
    validatePublishReadiness({
      title: '   ',
      slug: 'nuevo-post',
      content_markdown: 'Contenido',
      blocks: [],
    }).ok,
    false
  );
  assert.equal(
    validatePublishReadiness({
      title: 'Sin contenido',
      slug: 'sin-contenido',
      content_markdown: '   ',
      blocks: [],
    }).ok,
    false
  );
});
