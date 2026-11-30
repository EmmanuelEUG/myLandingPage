import { useCallback, useEffect, useState } from 'react';
import type { CmsGatewayPort } from '../../application/ports.ts';
import type { BlogPost, PostStatus } from '../../domain/models.ts';
import {
  buildPostUpsertPayload,
  createEmptyDraft,
  draftFromBlogPost,
  parseMarkdownToBlocks,
  validateBeforePublish,
  type PostDraftState,
} from '../../domain/postSerialization.ts';

export function usePostEditor(gateway: CmsGatewayPort) {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [statusFilter, setStatusFilter] = useState<PostStatus | ''>('');
  const [searchText, setSearchText] = useState('');
  const [draft, setDraft] = useState<PostDraftState>(() => createEmptyDraft());
  const [loadingList, setLoadingList] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const data = await gateway.listAdminPosts(statusFilter);
      setPosts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los artículos.');
    } finally {
      setLoadingList(false);
    }
  }, [gateway, statusFilter]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  function startNewDraft() {
    setDraft(createEmptyDraft());
    setNotice(null);
    setError(null);
  }

  function selectPost(post: BlogPost) {
    setDraft(draftFromBlogPost(post));
    setNotice(null);
    setError(null);
  }

  function importMarkdownAsBlocks() {
    if (!draft.content_markdown.trim()) {
      setError('El campo Markdown está vacío; no hay contenido para convertir.');
      return;
    }
    const parsed = parseMarkdownToBlocks(draft.content_markdown);
    setDraft((prev) => ({ ...prev, blocks: parsed }));
    setError(null);
    setNotice(`Se importaron ${parsed.length} bloques desde Markdown.`);
  }

  async function saveDraft(targetStatus?: PostStatus) {
    setError(null);
    setNotice(null);

    if (!draft.title.trim()) {
      setError('El título es obligatorio.');
      return;
    }

    if (targetStatus === 'published') {
      const readiness = validateBeforePublish(draft);
      if (!readiness.ok) {
        setError(readiness.error);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = buildPostUpsertPayload(draft);
      let saved = await gateway.savePost(payload, draft.id);
      if (targetStatus && saved.status !== targetStatus) {
        saved = await gateway.transitionPostStatus(saved.id, targetStatus);
      }
      setDraft(draftFromBlogPost(saved));
      await loadPosts();
      setNotice(
        targetStatus === 'published'
          ? `Artículo "${saved.title}" publicado en vivo.`
          : targetStatus === 'review'
            ? `Artículo "${saved.title}" enviado a revisión.`
            : `Borrador "${saved.title}" guardado correctamente.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible guardar el artículo.');
    } finally {
      setSaving(false);
    }
  }

  async function removeCurrentPost() {
    if (!draft.id) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await gateway.deletePost(draft.id);
      setDraft(createEmptyDraft());
      await loadPosts();
      setNotice('Artículo eliminado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el artículo.');
    } finally {
      setSaving(false);
    }
  }

  const filteredPosts = posts.filter((p) => {
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    return `${p.title} ${p.slug} ${p.category}`.toLowerCase().includes(q);
  });

  return {
    posts: filteredPosts,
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
  };
}
