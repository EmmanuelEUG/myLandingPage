import { useState } from 'react';
import type { CmsGatewayPort } from '../../application/ports.ts';
import type { PostStatus } from '../../domain/models.ts';
import { slugify } from '../../domain/validators.ts';
import { BlockEditor } from '../components/BlockEditor.tsx';
import { MediaUploader } from '../components/MediaUploader.tsx';
import { PostPreviewPane } from '../components/PostPreviewPane.tsx';
import { usePostEditor } from '../hooks/usePostEditor.ts';

export interface PostsStudioViewProps {
  gateway: CmsGatewayPort;
}

type EditorMode = 'blocks' | 'markdown' | 'preview';

export function PostsStudioView({ gateway }: PostsStudioViewProps) {
  const {
    posts,
    statusFilter,
    setStatusFilter,
    searchText,
    setSearchText,
    draft,
    setDraft,
    loadingList,
    saving,
    error,
    notice,
    startNewDraft,
    selectPost,
    importMarkdownAsBlocks,
    saveDraft,
    removeCurrentPost,
  } = usePostEditor(gateway);

  const [mode, setMode] = useState<EditorMode>('blocks');

  return (
    <div className="posts-workspace">
      <aside className="glass-card" aria-label="Lista de artículos">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
          <span className="mono-label">Artículos ({posts.length})</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={startNewDraft}>
            + Nuevo
          </button>
        </div>

        <div className="field">
          <input
            type="search"
            className="input"
            placeholder="Buscar título o slug..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>

        <div className="field">
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PostStatus | '')}
          >
            <option value="">Todos los estados</option>
            <option value="draft">Borradores</option>
            <option value="review">En revisión</option>
            <option value="published">Publicados</option>
            <option value="archived">Archivados</option>
          </select>
        </div>

        {loadingList ? (
          <p className="muted" style={{ fontSize: '0.86rem' }}>Cargando artículos...</p>
        ) : posts.length === 0 ? (
          <p className="muted" style={{ fontSize: '0.86rem' }}>Sin artículos en este filtro.</p>
        ) : (
          <div className="posts-sidebar-scroll">
            {posts.map((post) => (
              <button
                key={post.id}
                type="button"
                className={`posts-list-item ${draft.id === post.id ? 'active' : ''}`}
                onClick={() => selectPost(post)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginBottom: '0.3rem' }}>
                  <span className={`badge ${post.status}`}>{post.status}</span>
                  <span className="muted" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem' }}>
                    {post.reading_time_min} min
                  </span>
                </div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{post.title}</div>
                <div className="muted" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>
                  /{post.slug}
                </div>
              </button>
            ))}
          </div>
        )}
      </aside>

      <section className="glass-card" aria-label="Editor del artículo">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '1rem',
            paddingBottom: '0.9rem',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'blocks' ? 'btn-primary' : ''}`}
              onClick={() => setMode('blocks')}
            >
              Bloques ({draft.blocks.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'markdown' ? 'btn-primary' : ''}`}
              onClick={() => setMode('markdown')}
            >
              Markdown
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'preview' ? 'btn-primary' : ''}`}
              onClick={() => setMode('preview')}
            >
              Vista previa Galaxia
            </button>
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={saving}
              onClick={() => void saveDraft()}
            >
              {saving ? 'Guardando...' : 'Guardar borrador'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={saving}
              onClick={() => void saveDraft('review')}
            >
              Enviar a revisión
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={saving}
              onClick={() => void saveDraft('published')}
            >
              Publicar
            </button>
            {draft.id && draft.status === 'published' && (
              <button
                type="button"
                className="btn btn-pink btn-sm"
                disabled={saving}
                onClick={() => void saveDraft('archived')}
              >
                Archivar
              </button>
            )}
            {draft.id && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={saving}
                onClick={() => void removeCurrentPost()}
              >
                Eliminar
              </button>
            )}
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {notice && <div className="alert alert-ok">{notice}</div>}

        <div className="split-2">
          <div className="field">
            <label htmlFor="post-title">Título</label>
            <input
              id="post-title"
              className="input"
              value={draft.title}
              placeholder="Ej. Cómo diseñamos NasKob 2026"
              onChange={(e) => {
                const nextTitle = e.target.value;
                setDraft((prev) => ({
                  ...prev,
                  title: nextTitle,
                  slug: prev.id ? prev.slug : slugify(nextTitle),
                }));
              }}
            />
          </div>

          <div className="field">
            <label htmlFor="post-slug">Slug URL</label>
            <input
              id="post-slug"
              className="input"
              value={draft.slug}
              placeholder="como-disenamos-naskob-2026"
              onChange={(e) => setDraft((prev) => ({ ...prev, slug: e.target.value }))}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="post-excerpt">Extracto / Resumen</label>
          <textarea
            id="post-excerpt"
            className="textarea"
            style={{ minHeight: '64px' }}
            value={draft.excerpt}
            onChange={(e) => setDraft((prev) => ({ ...prev, excerpt: e.target.value }))}
          />
        </div>

        <div className="split-2">
          <div className="field">
            <label htmlFor="post-category">Categoría</label>
            <input
              id="post-category"
              className="input"
              value={draft.category}
              onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="post-tags">Tags (separados por coma)</label>
            <input
              id="post-tags"
              className="input"
              placeholder="FastAPI, Kotlin, AWS"
              value={draft.tagsText}
              onChange={(e) => setDraft((prev) => ({ ...prev, tagsText: e.target.value }))}
            />
          </div>
        </div>

        <MediaUploader
          gateway={gateway}
          label="Portada del artículo"
          value={draft.cover_image}
          onChange={(cover_image) => setDraft((prev) => ({ ...prev, cover_image }))}
        />

        {mode === 'blocks' && (
          <BlockEditor
            gateway={gateway}
            blocks={draft.blocks}
            onChange={(blocks) => setDraft((prev) => ({ ...prev, blocks }))}
          />
        )}

        {mode === 'markdown' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
              <span className="muted" style={{ fontSize: '0.84rem' }}>
                Escribe o pega Markdown y opcionalmente conviértelo en bloques editables.
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={importMarkdownAsBlocks}
              >
                Importar Markdown → Bloques
              </button>
            </div>
            <div className="field">
              <textarea
                className="textarea"
                style={{ minHeight: '260px', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}
                value={draft.content_markdown}
                placeholder="## Título&#10;&#10;Contenido técnico en Markdown..."
                onChange={(e) => setDraft((prev) => ({ ...prev, content_markdown: e.target.value }))}
              />
            </div>
          </div>
        )}

        {mode === 'preview' && <PostPreviewPane draft={draft} apiBase={gateway.apiBase} />}

        <div className="glass-card" style={{ marginTop: '1.15rem', background: 'rgba(9, 8, 20, 0.7)' }}>
          <div className="mono-label" style={{ marginBottom: '0.75rem' }}>Inspector & SEO</div>
          <div className="split-2">
            <div className="field">
              <label htmlFor="post-seo-title">SEO Title</label>
              <input
                id="post-seo-title"
                className="input"
                value={draft.seo_title}
                onChange={(e) => setDraft((prev) => ({ ...prev, seo_title: e.target.value }))}
              />
            </div>
            <div className="field">
              <label htmlFor="post-author">Autor</label>
              <input
                id="post-author"
                className="input"
                value={draft.author}
                onChange={(e) => setDraft((prev) => ({ ...prev, author: e.target.value }))}
              />
            </div>
          </div>
          <div className="field" style={{ marginBottom: '0.6rem' }}>
            <label htmlFor="post-seo-desc">SEO Description</label>
            <input
              id="post-seo-desc"
              className="input"
              value={draft.seo_description}
              onChange={(e) => setDraft((prev) => ({ ...prev, seo_description: e.target.value }))}
            />
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem' }}>
            <input
              type="checkbox"
              checked={draft.show_toc}
              onChange={(e) => setDraft((prev) => ({ ...prev, show_toc: e.target.checked }))}
            />
            Mostrar tabla de contenidos (TOC) en el lector
          </label>
        </div>
      </section>
    </div>
  );
}
