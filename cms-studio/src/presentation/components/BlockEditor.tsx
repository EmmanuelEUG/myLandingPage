import type { CmsGatewayPort } from '../../application/ports.ts';
import type { ContentBlock, ContentBlockType } from '../../domain/models.ts';
import { createEmptyBlock } from '../../domain/postSerialization.ts';
import { MediaUploader } from './MediaUploader.tsx';

export interface BlockEditorProps {
  gateway: CmsGatewayPort;
  blocks: ContentBlock[];
  onChange: (nextBlocks: ContentBlock[]) => void;
}

const BLOCK_TYPES: Array<{ type: ContentBlockType; label: string }> = [
  { type: 'paragraph', label: '+ Párrafo' },
  { type: 'h2', label: '+ Título H2' },
  { type: 'h3', label: '+ Subtítulo H3' },
  { type: 'code', label: '+ Código' },
  { type: 'callout', label: '+ Callout' },
  { type: 'list', label: '+ Lista' },
  { type: 'quote', label: '+ Cita' },
  { type: 'image', label: '+ Imagen' },
  { type: 'divider', label: '+ Separador' },
];

export function BlockEditor({ gateway, blocks, onChange }: BlockEditorProps) {
  function updateAt(index: number, patch: Partial<ContentBlock>) {
    onChange(blocks.map((blk, i) => (i === index ? { ...blk, ...patch } : blk)));
  }

  function removeAt(index: number) {
    onChange(blocks.filter((_, i) => i !== index));
  }

  function moveAt(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onChange(copy);
  }

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '1rem' }}>
        {BLOCK_TYPES.map((bt) => (
          <button
            key={bt.type}
            type="button"
            className="btn btn-sm"
            onClick={() => onChange([...blocks, createEmptyBlock(bt.type)])}
          >
            {bt.label}
          </button>
        ))}
      </div>

      {blocks.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '1.75rem' }}>
          <p className="muted" style={{ margin: 0 }}>
            Aún no hay bloques estructurados. Añade uno arriba o importa desde Markdown.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {blocks.map((block, index) => (
            <div
              key={block.id || `block-${index}`}
              className="glass-card"
              style={{ padding: '0.95rem 1rem' }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.65rem',
                }}
              >
                <span className="badge">{block.type.toUpperCase()}</span>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={index === 0}
                    onClick={() => moveAt(index, -1)}
                    title="Subir bloque"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={index === blocks.length - 1}
                    onClick={() => moveAt(index, 1)}
                    title="Bajar bloque"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => removeAt(index)}
                  >
                    Quitar
                  </button>
                </div>
              </div>

              {(block.type === 'paragraph' || block.type === 'h2' || block.type === 'h3') && (
                <div className="field" style={{ marginBottom: 0 }}>
                  <textarea
                    className="textarea"
                    style={{ minHeight: block.type === 'paragraph' ? '88px' : '48px' }}
                    value={block.text || ''}
                    placeholder={block.type === 'paragraph' ? 'Escribe el contenido del párrafo...' : 'Texto del encabezado'}
                    onChange={(e) => updateAt(index, { text: e.target.value })}
                  />
                </div>
              )}

              {block.type === 'code' && (
                <div>
                  <div className="split-2">
                    <div className="field">
                      <label>Lenguaje</label>
                      <input
                        className="input"
                        value={block.language || ''}
                        placeholder="python, kotlin, ts..."
                        onChange={(e) => updateAt(index, { language: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label>Archivo / etiqueta</label>
                      <input
                        className="input"
                        value={block.filename || ''}
                        placeholder="app/main.py"
                        onChange={(e) => updateAt(index, { filename: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Código fuente</label>
                    <textarea
                      className="textarea"
                      style={{ fontFamily: 'var(--font-mono)', fontSize: '0.84rem', minHeight: '120px' }}
                      value={block.code || ''}
                      onChange={(e) => updateAt(index, { code: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {block.type === 'callout' && (
                <div>
                  <div className="split-2">
                    <div className="field">
                      <label>Variante visual</label>
                      <select
                        className="select"
                        value={block.variant || block.tone || 'cyan'}
                        onChange={(e) => updateAt(index, { variant: e.target.value })}
                      >
                        <option value="cyan">Cyan</option>
                        <option value="violet">Violeta</option>
                        <option value="pink">Rosa</option>
                        <option value="info">Info</option>
                        <option value="tip">Tip</option>
                        <option value="warning">Warning</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Título</label>
                      <input
                        className="input"
                        value={block.title || ''}
                        onChange={(e) => updateAt(index, { title: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Contenido del callout</label>
                    <textarea
                      className="textarea"
                      value={block.text || ''}
                      onChange={(e) => updateAt(index, { text: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {block.type === 'list' && (
                <div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.55rem', fontSize: '0.84rem' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(block.ordered)}
                      onChange={(e) => updateAt(index, { ordered: e.target.checked })}
                    />
                    Lista numerada (ordered)
                  </label>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Elementos (uno por línea)</label>
                    <textarea
                      className="textarea"
                      value={(block.items || []).join('\n')}
                      onChange={(e) =>
                        updateAt(index, { items: e.target.value.split('\n') })
                      }
                    />
                  </div>
                </div>
              )}

              {block.type === 'quote' && (
                <div>
                  <div className="field">
                    <label>Cita</label>
                    <textarea
                      className="textarea"
                      value={block.text || ''}
                      onChange={(e) => updateAt(index, { text: e.target.value })}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Autor / atribución</label>
                    <input
                      className="input"
                      value={block.cite || block.author || ''}
                      onChange={(e) => updateAt(index, { cite: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {block.type === 'image' && (
                <div>
                  <MediaUploader
                    gateway={gateway}
                    label="Imagen del bloque"
                    value={block.url || ''}
                    onChange={(url) => updateAt(index, { url })}
                  />
                  <div className="split-2">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Texto alternativo (alt)</label>
                      <input
                        className="input"
                        value={block.alt || ''}
                        onChange={(e) => updateAt(index, { alt: e.target.value })}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Pie de foto (caption)</label>
                      <input
                        className="input"
                        value={block.caption || ''}
                        onChange={(e) => updateAt(index, { caption: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {block.type === 'divider' && (
                <div className="muted" style={{ fontSize: '0.82rem' }}>
                  Línea divisoria cósmica horizontal.
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
