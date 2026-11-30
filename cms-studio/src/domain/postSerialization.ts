import type {
  BlogPost,
  ContentBlock,
  ContentBlockType,
  PostStatus,
  PostUpsertPayload,
} from './models.ts';
import { slugify, validatePublishReadiness } from './validators.ts';

export interface PostDraftState {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  content_markdown: string;
  blocks: ContentBlock[];
  category: string;
  tagsText: string;
  cover_image: string;
  author: string;
  show_toc: boolean;
  seo_title: string;
  seo_description: string;
  status: PostStatus;
}

function makeBlockId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `blk_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createEmptyDraft(): PostDraftState {
  return {
    title: '',
    slug: '',
    excerpt: '',
    content_markdown: '',
    blocks: [],
    category: 'Arquitectura',
    tagsText: '',
    cover_image: '',
    author: 'Emmanuel Urbina Guerrero',
    show_toc: true,
    seo_title: '',
    seo_description: '',
    status: 'draft',
  };
}

export function draftFromBlogPost(post: BlogPost): PostDraftState {
  return {
    id: post.id,
    title: post.title || '',
    slug: post.slug || '',
    excerpt: post.excerpt || '',
    content_markdown: post.content_markdown || '',
    blocks: Array.isArray(post.blocks)
      ? post.blocks.map((b) => ({ ...b, id: b.id || makeBlockId() }))
      : [],
    category: post.category || 'Arquitectura',
    tagsText: Array.isArray(post.tags) ? post.tags.join(', ') : '',
    cover_image: post.cover_image || '',
    author: post.author || 'Emmanuel Urbina Guerrero',
    show_toc: post.show_toc ?? true,
    seo_title: post.seo_title || '',
    seo_description: post.seo_description || '',
    status: post.status || 'draft',
  };
}

export function createEmptyBlock(type: ContentBlockType): ContentBlock {
  const id = makeBlockId();
  switch (type) {
    case 'h2':
      return { id, type: 'h2', text: 'Nueva sección' };
    case 'h3':
      return { id, type: 'h3', text: 'Subsección' };
    case 'code':
      return {
        id,
        type: 'code',
        language: 'python',
        filename: 'snippet.py',
        code: '',
        show_line_numbers: true,
      };
    case 'callout':
      return { id, type: 'callout', variant: 'cyan', title: 'Nota técnica', text: '' };
    case 'list':
      return { id, type: 'list', ordered: false, items: ['Primer punto'] };
    case 'quote':
      return { id, type: 'quote', text: '', cite: 'Emmanuel Urbina' };
    case 'image':
      return { id, type: 'image', url: '', alt: '', caption: '' };
    case 'divider':
      return { id, type: 'divider' };
    case 'paragraph':
    default:
      return { id, type: 'paragraph', text: '' };
  }
}

export function normalizeBlocksForApi(blocks: ContentBlock[]): ContentBlock[] {
  if (!Array.isArray(blocks)) return [];
  return blocks.map((raw) => {
    const clean: ContentBlock = {
      id: raw.id || makeBlockId(),
      type: raw.type,
    };
    if (raw.text !== undefined) clean.text = raw.text;
    if (raw.type === 'list') {
      clean.ordered = Boolean(raw.ordered);
      clean.items = (raw.items || []).map((item) => item.trim()).filter(Boolean);
    }
    if (raw.type === 'code') {
      clean.language = raw.language || 'text';
      clean.filename = raw.filename || '';
      clean.code = raw.code || '';
      clean.show_line_numbers = Boolean(raw.show_line_numbers);
    }
    if (raw.type === 'callout') {
      clean.variant = raw.variant || raw.tone || 'info';
      clean.title = raw.title || '';
    }
    if (raw.type === 'quote') {
      clean.cite = raw.cite || raw.author || '';
    }
    if (raw.type === 'image') {
      clean.url = raw.url || '';
      clean.alt = raw.alt || '';
      clean.caption = raw.caption || '';
    }
    return clean;
  });
}

export function parseMarkdownToBlocks(markdown: string): ContentBlock[] {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: ContentBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim() || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({
        id: makeBlockId(),
        type: 'code',
        language,
        filename: '',
        code: codeLines.join('\n'),
        show_line_numbers: true,
      });
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push({ id: makeBlockId(), type: 'divider' });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push({ id: makeBlockId(), type: 'h3', text: trimmed.slice(4).trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      blocks.push({ id: makeBlockId(), type: 'h2', text: trimmed.slice(3).trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      blocks.push({ id: makeBlockId(), type: 'quote', text: trimmed.slice(2).trim(), cite: '' });
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ id: makeBlockId(), type: 'list', ordered: false, items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ id: makeBlockId(), type: 'list', ordered: true, items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('## ') &&
      !lines[i].trim().startsWith('### ') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('> ') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^---+$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ id: makeBlockId(), type: 'paragraph', text: paraLines.join(' ') });
    }
  }

  return blocks;
}

export function buildPostUpsertPayload(draft: PostDraftState): PostUpsertPayload {
  const cleanTags: string[] = [];
  const seen = new Set<string>();
  for (const part of String(draft.tagsText || '').split(',')) {
    const trimmed = part.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      cleanTags.push(trimmed);
    }
  }

  const effectiveSlug = draft.slug.trim() || slugify(draft.title);

  return {
    ...(draft.id ? { id: draft.id } : {}),
    slug: effectiveSlug,
    title: draft.title.trim(),
    excerpt: draft.excerpt.trim(),
    content_markdown: draft.content_markdown,
    blocks: normalizeBlocksForApi(draft.blocks),
    category: draft.category.trim(),
    tags: cleanTags,
    cover_image: draft.cover_image.trim(),
    author: draft.author.trim(),
    show_toc: Boolean(draft.show_toc),
    seo_title: draft.seo_title.trim(),
    seo_description: draft.seo_description.trim(),
    status: draft.status,
  };
}

export function validateBeforePublish(draft: PostDraftState): {
  ok: boolean;
  error: string | null;
} {
  const effectiveSlug = draft.slug.trim() || slugify(draft.title);
  return validatePublishReadiness({
    title: draft.title,
    slug: effectiveSlug,
    content_markdown: draft.content_markdown,
    blocks: draft.blocks,
  });
}
