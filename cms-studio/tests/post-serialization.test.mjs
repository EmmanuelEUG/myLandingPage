import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyDraft,
  createEmptyBlock,
  normalizeBlocksForApi,
  parseMarkdownToBlocks,
  buildPostUpsertPayload,
  validateBeforePublish,
} from '../src/domain/postSerialization.ts';

test('createEmptyBlock builds valid defaults for all 9 block types', () => {
  const types = ['paragraph', 'h2', 'h3', 'code', 'callout', 'list', 'quote', 'image', 'divider'];
  for (const type of types) {
    const block = createEmptyBlock(type);
    assert.equal(block.type, type);
    assert.ok(typeof block.id === 'string' && block.id.length > 0);
  }
});

test('parseMarkdownToBlocks converts headings, code fences, lists, quotes, dividers, and paragraphs', () => {
  const md = [
    '## Arquitectura Orbital',
    '',
    'Primer párrafo técnico.',
    '',
    '- Punto uno',
    '- Punto dos',
    '',
    '```python',
    'print("hola")',
    '```',
    '',
    '> Cita importante',
    '',
    '---',
  ].join('\n');

  const blocks = parseMarkdownToBlocks(md);
  assert.deepEqual(
    blocks.map((b) => b.type),
    ['h2', 'paragraph', 'list', 'code', 'quote', 'divider']
  );
  assert.equal(blocks[0].text, 'Arquitectura Orbital');
  assert.deepEqual(blocks[2].items, ['Punto uno', 'Punto dos']);
  assert.equal(blocks[3].language, 'python');
  assert.equal(blocks[3].code, 'print("hola")');
  assert.equal(blocks[4].text, 'Cita importante');
});

test('normalizeBlocksForApi maps legacy tone/author and strips blank list items', () => {
  const normalized = normalizeBlocksForApi([
    { type: 'callout', tone: 'pink', title: 'Aviso', text: 'Hola' },
    { type: 'quote', text: 'Cita', author: 'Emmanuel' },
    { type: 'list', ordered: true, items: ['Uno', '   ', 'Dos'] },
  ]);
  assert.equal(normalized[0].variant, 'pink');
  assert.equal(normalized[1].cite, 'Emmanuel');
  assert.deepEqual(normalized[2].items, ['Uno', 'Dos']);
});

test('buildPostUpsertPayload generates slug fallback and normalizes tags', () => {
  const draft = createEmptyDraft();
  draft.title = 'Sistema Satelital 2026!';
  draft.tagsText = 'FastAPI,  AWS , FastAPI, Python ';
  draft.blocks = [{ type: 'paragraph', text: 'Contenido técnico' }];

  const payload = buildPostUpsertPayload(draft);
  assert.equal(payload.slug, 'sistema-satelital-2026');
  assert.deepEqual(payload.tags, ['FastAPI', 'AWS', 'Python']);
  assert.equal(payload.blocks.length, 1);
});

test('validateBeforePublish blocks invalid slugs or empty posts', () => {
  const draft = createEmptyDraft();
  draft.title = 'Artículo Válido';
  draft.slug = 'articulo-valido';
  assert.equal(validateBeforePublish(draft).ok, false);

  draft.blocks = [{ type: 'paragraph', text: 'Cuerpo completo' }];
  assert.equal(validateBeforePublish(draft).ok, true);
});
