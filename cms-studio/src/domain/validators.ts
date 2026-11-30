import type { ContentBlock } from './models.ts';

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024;

const ALLOWED_IMAGE_MIME_EXTS: Record<string, string[]> = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'image/gif': ['.gif'],
};

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const LATIN_MAP: Record<string, string> = {
  á: 'a',
  à: 'a',
  ä: 'a',
  â: 'a',
  ã: 'a',
  é: 'e',
  è: 'e',
  ë: 'e',
  ê: 'e',
  í: 'i',
  ì: 'i',
  ï: 'i',
  î: 'i',
  ó: 'o',
  ò: 'o',
  ö: 'o',
  ô: 'o',
  õ: 'o',
  ú: 'u',
  ù: 'u',
  ü: 'u',
  û: 'u',
  ñ: 'n',
  ç: 'c',
};

export function slugify(input: string): string {
  const lowered = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[áàäâãéèëêíìïîóòöôõúùüûñç]/g, (ch) => LATIN_MAP[ch] ?? ch);

  return lowered
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isValidSlug(value: string): boolean {
  return typeof value === 'string' && SLUG_REGEX.test(value);
}

function countWords(text: string): number {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function calculateReadingTimeMin(input: {
  blocks?: ContentBlock[];
  content_markdown?: string;
}): number {
  const blocks = Array.isArray(input.blocks) ? input.blocks : [];
  let words = 0;

  if (blocks.length > 0) {
    for (const block of blocks) {
      words += countWords(block.text || '');
      words += countWords(block.title || '');
      words += countWords(block.cite || block.author || '');
      words += countWords(block.caption || '');
      words += countWords(block.code || '');
      if (Array.isArray(block.items)) {
        words += countWords(block.items.join(' '));
      }
    }
  } else {
    words = countWords(input.content_markdown || '');
  }

  return Math.max(1, Math.ceil(words / 200));
}

export interface FileCandidate {
  name: string;
  type: string;
  size: number;
}

export function validateImageFileCandidate(file: FileCandidate): {
  ok: boolean;
  error: string | null;
} {
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    return { ok: false, error: 'El archivo seleccionado está vacío.' };
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return { ok: false, error: 'El archivo supera el límite permitido de 5 MB.' };
  }

  const normalizedMime = String(file.type || '').split(';', 1)[0].trim().toLowerCase();
  const allowedExts = ALLOWED_IMAGE_MIME_EXTS[normalizedMime];
  if (!allowedExts) {
    return {
      ok: false,
      error: 'Formato no permitido. Solo se aceptan imágenes PNG, JPEG, WEBP o GIF.',
    };
  }

  const cleanName = String(file.name || '').trim().toLowerCase();
  const dotIdx = cleanName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? cleanName.slice(dotIdx) : '';
  if (!allowedExts.includes(ext)) {
    return {
      ok: false,
      error: `La extensión '${ext || 'sin extensión'}' no coincide con el tipo ${normalizedMime}.`,
    };
  }

  return { ok: true, error: null };
}

export function resolveStudioMediaUrl(rawUrl: string, apiBase = ''): string {
  const trimmed = String(rawUrl || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  if (!trimmed || trimmed.startsWith('//')) return '';

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith('/media/')) {
    const cleanBase = String(apiBase || '').replace(/\/+$/, '');
    return cleanBase ? `${cleanBase}${trimmed}` : trimmed;
  }

  if (/^(?:\.\/|\/)[^\s]*$/.test(trimmed)) {
    return trimmed;
  }

  return '';
}

export function validatePublishReadiness(post: {
  title: string;
  slug: string;
  content_markdown: string;
  blocks: ContentBlock[];
}): { ok: boolean; error: string | null } {
  if (!post.title || !post.title.trim()) {
    return { ok: false, error: 'El artículo requiere un título antes de publicarse.' };
  }
  if (!isValidSlug(post.slug)) {
    return {
      ok: false,
      error: 'El slug debe usar formato kebab-case en minúsculas (ejemplo: mi-articulo-2026).',
    };
  }

  const hasBlocks = Array.isArray(post.blocks) && post.blocks.length > 0;
  const hasMarkdown = Boolean(post.content_markdown && post.content_markdown.trim());
  if (!hasBlocks && !hasMarkdown) {
    return {
      ok: false,
      error: 'Agrega al menos un bloque o contenido Markdown antes de publicar.',
    };
  }

  return { ok: true, error: null };
}
