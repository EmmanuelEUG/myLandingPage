import { calculateReadingTimeMin, resolveStudioMediaUrl } from '../../domain/validators.ts';
import type { PostDraftState } from '../../domain/postSerialization.ts';

export interface PostPreviewPaneProps {
  draft: PostDraftState;
  apiBase: string;
}

export function PostPreviewPane({ draft, apiBase }: PostPreviewPaneProps) {
  const coverUrl = resolveStudioMediaUrl(draft.cover_image, apiBase);
  const readingMin = calculateReadingTimeMin({
    blocks: draft.blocks,
    content_markdown: draft.content_markdown,
  });
  const tags = draft.tagsText
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  return (
    <article className="preview-article">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <span className="badge">{draft.category || 'Sin categoría'}</span>
        <span className={`badge ${draft.status}`}>{draft.status.toUpperCase()}</span>
        <span className="badge">{readingMin} min lectura</span>
      </div>

      <h2 style={{ margin: '0 0 0.65rem', fontSize: '1.65rem', lineHeight: 1.2 }}>
        {draft.title || 'Título del artículo'}
      </h2>

      {draft.excerpt && (
        <p className="muted" style={{ marginTop: 0, marginBottom: '1rem', fontSize: '0.96rem' }}>
          {draft.excerpt}
        </p>
      )}

      {coverUrl && (
        <img
          src={coverUrl}
          alt={draft.title || 'Portada del artículo'}
          style={{
            width: '100%',
            maxHeight: '280px',
            objectFit: 'cover',
            borderRadius: '12px',
            border: '1px solid var(--border)',
            marginBottom: '1.15rem',
          }}
        />
      )}

      {tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '1.15rem' }}>
          {tags.map((tag) => (
            <span key={tag} className="badge">
              #{tag}
            </span>
          ))}
        </div>
      )}

      {draft.blocks.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {draft.blocks.map((block, i) => {
            if (block.type === 'h2') {
              return (
                <h3 key={block.id || i} style={{ margin: '0.6rem 0 0', color: 'var(--cyan)', fontSize: '1.25rem' }}>
                  {block.text}
                </h3>
              );
            }
            if (block.type === 'h3') {
              return (
                <h4 key={block.id || i} style={{ margin: '0.4rem 0 0', color: 'var(--violet)', fontSize: '1.05rem' }}>
                  {block.text}
                </h4>
              );
            }
            if (block.type === 'paragraph') {
              return (
                <p key={block.id || i} style={{ margin: 0 }}>
                  {block.text}
                </p>
              );
            }
            if (block.type === 'code') {
              return (
                <div key={block.id || i}>
                  {block.filename && (
                    <div className="mono-label" style={{ marginBottom: '0.25rem' }}>
                      {block.filename} · {block.language || 'code'}
                    </div>
                  )}
                  <pre className="preview-code">
                    <code>{block.code}</code>
                  </pre>
                </div>
              );
            }
            if (block.type === 'callout') {
              const variant = block.variant || block.tone || 'cyan';
              return (
                <div key={block.id || i} className={`preview-callout ${variant}`}>
                  {block.title && <strong style={{ display: 'block', marginBottom: '0.25rem' }}>{block.title}</strong>}
                  <span>{block.text}</span>
                </div>
              );
            }
            if (block.type === 'list') {
              const items = (block.items || []).filter((item) => item.trim());
              return block.ordered ? (
                <ol key={block.id || i} style={{ margin: 0, paddingLeft: '1.25rem' }}>
                  {items.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ol>
              ) : (
                <ul key={block.id || i} style={{ margin: 0, paddingLeft: '1.25rem' }}>
                  {items.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              );
            }
            if (block.type === 'quote') {
              return (
                <blockquote
                  key={block.id || i}
                  style={{
                    margin: 0,
                    padding: '0.75rem 1rem',
                    borderLeft: '3px solid var(--pink)',
                    background: 'rgba(242, 162, 206, 0.06)',
                    borderRadius: '0 8px 8px 0',
                  }}
                >
                  <div>“{block.text}”</div>
                  {(block.cite || block.author) && (
                    <footer className="muted" style={{ fontSize: '0.8rem', marginTop: '0.35rem' }}>
                      — {block.cite || block.author}
                    </footer>
                  )}
                </blockquote>
              );
            }
            if (block.type === 'image') {
              const imgUrl = resolveStudioMediaUrl(block.url || '', apiBase);
              return (
                <figure key={block.id || i} style={{ margin: 0 }}>
                  {imgUrl && (
                    <img
                      src={imgUrl}
                      alt={block.alt || ''}
                      style={{ maxWidth: '100%', borderRadius: '10px', border: '1px solid var(--border)' }}
                    />
                  )}
                  {block.caption && (
                    <figcaption className="muted" style={{ fontSize: '0.8rem', marginTop: '0.35rem' }}>
                      {block.caption}
                    </figcaption>
                  )}
                </figure>
              );
            }
            if (block.type === 'divider') {
              return <hr key={block.id || i} style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />;
            }
            return null;
          })}
        </div>
      ) : (
        <pre
          style={{
            whiteSpace: 'pre-wrap',
            fontFamily: 'var(--font-sans)',
            margin: 0,
            color: 'var(--paper)',
          }}
        >
          {draft.content_markdown || 'Escribe bloques o Markdown para ver la vista previa aquí.'}
        </pre>
      )}
    </article>
  );
}
