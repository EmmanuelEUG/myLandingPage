import { escapeHtml, resolveAssetUrl } from './cms-config.js';

const ALLOWED_HTML_TAGS = new Set([
    'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'strong', 'b', 'em', 'i', 'del', 's', 'code', 'pre',
    'blockquote', 'ul', 'ol', 'li', 'a', 'img',
    'figure', 'figcaption', 'div', 'span', 'footer', 'section', 'time',
    'table', 'thead', 'tbody', 'tr', 'th', 'td'
]);

const VOID_HTML_TAGS = new Set(['br', 'hr', 'img']);

const DANGEROUS_WHOLE_TAGS_RE = /<\s*(script|style|iframe|object|embed|svg|math|noscript|template|form|input|button|textarea|select|option|meta|link|base)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>|<\s*(script|style|iframe|object|embed|svg|math|noscript|template|form|input|button|textarea|select|option|meta|link|base)\b[^>]*\/?>/gi;

const CODE_KEYWORDS = new Set([
    'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
    'data', 'def', 'default', 'del', 'else', 'elif', 'enum', 'export', 'extends',
    'false', 'False', 'finally', 'for', 'from', 'fun', 'function', 'if', 'import',
    'in', 'interface', 'is', 'let', 'match', 'new', 'none', 'None', 'null', 'or',
    'and', 'not', 'pass', 'private', 'public', 'raise', 'return', 'sealed',
    'select', 'self', 'static', 'struct', 'switch', 'throw', 'true', 'True',
    'try', 'type', 'typeof', 'val', 'var', 'void', 'while', 'with', 'yield'
]);

function normalizeTextForSearch(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function safeFromCodePoint(cp) {
    return Number.isFinite(cp) && cp >= 0 && cp <= 0x10FFFF ? String.fromCodePoint(cp) : '';
}

function decodeHtmlEntities(value) {
    return String(value || '')
        .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => safeFromCodePoint(parseInt(hex, 16)))
        .replace(/&#([0-9]+);?/g, (_, dec) => safeFromCodePoint(parseInt(dec, 10)))
        .replace(/&colon;/gi, ':')
        .replace(/&tab;/gi, '\t')
        .replace(/&newline;/gi, '\n')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>');
}

export function slugifyHeading(text) {
    const base = String(text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
    return base || 'seccion';
}

function createUniqueHeadingId(text, usedIds) {
    const base = slugifyHeading(text);
    let candidate = base;
    let suffix = 2;
    while (usedIds.has(candidate)) {
        candidate = `${base}-${suffix}`;
        suffix += 1;
    }
    usedIds.add(candidate);
    return candidate;
}

function highlightCode(rawCode, language = '') {
    const code = String(rawCode ?? '');
    const lang = String(language || '').toLowerCase();
    const progLangs = new Set([
        'python', 'py', 'kotlin', 'kt', 'javascript', 'js', 'typescript', 'ts',
        'bash', 'sh', 'zsh', 'sql', 'java', 'go', 'rust', 'c', 'cpp'
    ]);
    if (!progLangs.has(lang)) {
        return escapeHtml(code);
    }
    const isHashCommentLang = ['python', 'py', 'bash', 'sh', 'zsh'].includes(lang);

    const tokenPattern = isHashCommentLang
        ? /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g
        : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

    let result = '';
    let lastIndex = 0;

    for (const match of code.matchAll(tokenPattern)) {
        const index = match.index ?? 0;
        if (index > lastIndex) {
            result += escapeHtml(code.slice(lastIndex, index));
        }

        const [full, commentTok, stringTok, numberTok, identTok] = match;
        if (commentTok) {
            result += `<span class="tok-cmt">${escapeHtml(commentTok)}</span>`;
        } else if (stringTok) {
            result += `<span class="tok-str">${escapeHtml(stringTok)}</span>`;
        } else if (numberTok) {
            result += `<span class="tok-num">${escapeHtml(numberTok)}</span>`;
        } else if (identTok) {
            if (CODE_KEYWORDS.has(identTok)) {
                result += `<span class="tok-kw">${escapeHtml(identTok)}</span>`;
            } else {
                const nextChar = code[index + full.length];
                if (nextChar === '(') {
                    result += `<span class="tok-fn">${escapeHtml(identTok)}</span>`;
                } else {
                    result += escapeHtml(identTok);
                }
            }
        }
        lastIndex = index + full.length;
    }

    if (lastIndex < code.length) {
        result += escapeHtml(code.slice(lastIndex));
    }

    return result;
}

function renderCodeFrame(code, language = '', filename = '') {
    const safeLang = String(language || 'text').toLowerCase().replace(/[^a-z0-9_+-]/g, '') || 'text';
    const langLabel = escapeHtml((language || 'TEXT').toUpperCase());
    const fileLabel = filename ? `<span>${escapeHtml(filename)}</span>` : '<span></span>';
    const highlighted = highlightCode(code, safeLang);
    return `<div class="code-frame"><div class="code-frame-header"><span>${langLabel}</span>${fileLabel}</div><pre><code class="language-${safeLang}">${highlighted}</code></pre></div>`;
}

function stripUnsafeRawHtmlFromProse(text) {
    let clean = String(text ?? '');
    let prev;
    do {
        prev = clean;
        clean = clean.replace(DANGEROUS_WHOLE_TAGS_RE, '');
    } while (clean !== prev);

    // Strip any inline raw HTML tags (e.g. <img onerror=...>, <a href=javascript:...>, <div onclick=...>)
    clean = clean.replace(/<\/?(?:img|a|div|span|video|audio|source|details|summary|marquee|body|head|html)\b[^>]*>/gi, '');
    return clean;
}

function renderInline(rawText, options = {}) {
    const { apiBase = '', siteRoot = '..' } = options;
    const placeholders = [];
    const reserve = html => {
        const idx = placeholders.length;
        placeholders.push(html);
        return `\u0000TOK${idx}\u0000`;
    };

    // 1. Preserve inline code spans first so code literals aren't altered
    let working = String(rawText ?? '').replace(/`([^`\n]+)`/g, (_, code) => {
        return reserve(`<code>${escapeHtml(code)}</code>`);
    });

    // 2. Strip any dangerous raw HTML tags before escaping prose
    working = stripUnsafeRawHtmlFromProse(working);

    // 3. Inline Markdown images ![alt](url)
    working = working.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, alt, rawUrl) => {
        const safeUrl = resolveAssetUrl(rawUrl, apiBase, siteRoot);
        if (!safeUrl) {
            return alt ? escapeHtml(alt) : '';
        }
        return reserve(`<img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(alt)}" loading="lazy">`);
    });

    // 4. Inline Markdown links [label](url)
    working = working.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, label, rawUrl, title) => {
        const safeUrl = resolveAssetUrl(rawUrl, apiBase, siteRoot);
        const safeLabel = escapeHtml(label);
        if (!safeUrl) {
            return safeLabel;
        }
        const isExternal = /^https?:\/\//i.test(safeUrl);
        const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        return reserve(`<a href="${escapeHtml(safeUrl)}"${titleAttr}${extra}>${safeLabel}</a>`);
    });

    // 5. Escape all remaining text
    working = escapeHtml(working);

    // 6. Apply inline typography safely on escaped text
    working = working
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/__([^_]+)__/g, '<strong>$1</strong>')
        .replace(/~~([^~]+)~~/g, '<del>$1</del>')
        .replace(/(^|[\s(>])\*([^*\n]+)\*(?=$|[\s).,;:!?<])/g, '$1<em>$2</em>')
        .replace(/(^|[\s(>])_([^_\n]+)_(?=$|[\s).,;:!?<])/g, '$1<em>$2</em>');

    // 7. Restore placeholders
    return working.replace(/\u0000TOK(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] ?? '');
}

/**
 * Sanitizes raw HTML strictly, removing active tags, event handlers, and non-allowlisted URLs.
 */
export function sanitizeHtml(raw, options = {}) {
    const { apiBase = '', siteRoot = '..' } = options;
    let html = String(raw ?? '');

    let prev;
    do {
        prev = html;
        html = html.replace(DANGEROUS_WHOLE_TAGS_RE, '');
    } while (html !== prev);

    return html.replace(/<\s*(\/?)\s*([a-zA-Z0-9:-]+)([^>]*)>/g, (_, isClosing, rawTag, rawAttrs) => {
        const tag = rawTag.toLowerCase();
        if (!ALLOWED_HTML_TAGS.has(tag)) {
            return '';
        }
        if (isClosing) {
            return VOID_HTML_TAGS.has(tag) ? '' : `</${tag}>`;
        }

        const safeAttrs = [];
        let hasTargetBlank = false;
        const attrRe = /([a-zA-Z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

        for (const match of String(rawAttrs || '').matchAll(attrRe)) {
            const attrName = match[1].toLowerCase();
            const rawVal = match[2] ?? match[3] ?? match[4] ?? '';

            if (attrName.startsWith('on') || attrName === 'style' || attrName === 'srcdoc' || attrName === 'formaction') {
                continue;
            }

            if (attrName === 'href' && tag === 'a') {
                const decoded = decodeHtmlEntities(rawVal);
                const safeUrl = resolveAssetUrl(decoded, apiBase, siteRoot);
                if (safeUrl) {
                    safeAttrs.push(`href="${escapeHtml(safeUrl)}"`);
                }
            } else if (attrName === 'src' && tag === 'img') {
                const decoded = decodeHtmlEntities(rawVal);
                const safeUrl = resolveAssetUrl(decoded, apiBase, siteRoot);
                if (safeUrl) {
                    safeAttrs.push(`src="${escapeHtml(safeUrl)}"`);
                }
            } else if (attrName === 'alt' && tag === 'img') {
                safeAttrs.push(`alt="${escapeHtml(rawVal)}"`);
            } else if (attrName === 'title' && (tag === 'a' || tag === 'img')) {
                safeAttrs.push(`title="${escapeHtml(rawVal)}"`);
            } else if (attrName === 'target' && tag === 'a' && rawVal === '_blank') {
                hasTargetBlank = true;
                safeAttrs.push('target="_blank"');
            } else if (attrName === 'loading' && tag === 'img' && (rawVal === 'lazy' || rawVal === 'eager')) {
                safeAttrs.push(`loading="${rawVal}"`);
            } else if (attrName === 'class') {
                const cleanClass = rawVal.replace(/[^a-zA-Z0-9 _-]/g, '').trim();
                if (cleanClass) safeAttrs.push(`class="${escapeHtml(cleanClass)}"`);
            } else if (attrName === 'id') {
                const cleanId = rawVal.replace(/[^a-zA-Z0-9_-]/g, '').trim();
                if (cleanId) safeAttrs.push(`id="${escapeHtml(cleanId)}"`);
            } else if (attrName === 'data-tone' && (rawVal === 'violet' || rawVal === 'pink' || rawVal === 'cyan')) {
                safeAttrs.push(`data-tone="${rawVal}"`);
            } else if (attrName === 'datetime' && tag === 'time') {
                safeAttrs.push(`datetime="${escapeHtml(rawVal)}"`);
            }
        }

        if (hasTargetBlank) {
            safeAttrs.push('rel="noopener noreferrer"');
        }

        const attrString = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
        return `<${tag}${attrString}>`;
    });
}

function stripYamlFrontmatter(markdown) {
    const text = String(markdown ?? '');
    return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
}

function wrapIntoSections(items) {
    const sections = [];
    let current = [];

    for (const item of items) {
        if (item.startsSection && current.length > 0) {
            sections.push(`<section class="detail-section">${current.join('')}</section>`);
            current = [];
        }
        current.push(item.html);
    }

    if (current.length > 0) {
        sections.push(`<section class="detail-section">${current.join('')}</section>`);
    }

    return sections.join('');
}

function renderBlocks(blocks, options = {}) {
    const { apiBase = '', siteRoot = '..' } = options;
    const toc = [];
    const usedIds = new Set();
    const parts = [];

    for (const block of blocks) {
        if (!block || typeof block !== 'object') continue;
        const type = String(block.type || 'paragraph').toLowerCase();

        switch (type) {
            case 'h2': {
                const plainText = String(block.text ?? block.content ?? '').trim();
                if (!plainText) break;
                const id = createUniqueHeadingId(plainText, usedIds);
                toc.push({ id, text: plainText, level: 2 });
                parts.push({
                    startsSection: true,
                    html: `<h2 id="${escapeHtml(id)}">${renderInline(plainText, options)}</h2>`
                });
                break;
            }
            case 'h3': {
                const plainText = String(block.text ?? block.content ?? '').trim();
                if (!plainText) break;
                const id = createUniqueHeadingId(plainText, usedIds);
                toc.push({ id, text: plainText, level: 3 });
                parts.push({
                    startsSection: false,
                    html: `<h3 id="${escapeHtml(id)}">${renderInline(plainText, options)}</h3>`
                });
                break;
            }
            case 'paragraph': {
                const text = String(block.text ?? block.content ?? '');
                if (!text.trim()) break;
                parts.push({
                    startsSection: false,
                    html: `<p>${renderInline(text, options)}</p>`
                });
                break;
            }
            case 'code': {
                const code = String(block.code ?? block.text ?? '');
                parts.push({
                    startsSection: false,
                    html: renderCodeFrame(code, block.language || '', block.filename || '')
                });
                break;
            }
            case 'callout': {
                const rawTone = String(block.tone || 'cyan').toLowerCase();
                const tone = ['violet', 'pink', 'cyan'].includes(rawTone) ? rawTone : 'cyan';
                const title = block.title ? `<strong>${escapeHtml(block.title)}</strong>` : '';
                const body = `<p>${renderInline(block.text ?? block.content ?? '', options)}</p>`;
                parts.push({
                    startsSection: false,
                    html: `<div class="callout-box" data-tone="${tone}">${title}${body}</div>`
                });
                break;
            }
            case 'list': {
                const items = Array.isArray(block.items) ? block.items : [];
                if (items.length === 0) break;
                const tag = block.ordered ? 'ol' : 'ul';
                const itemsHtml = items
                    .map(item => `<li>${renderInline(item, options)}</li>`)
                    .join('');
                parts.push({
                    startsSection: false,
                    html: `<${tag}>${itemsHtml}</${tag}>`
                });
                break;
            }
            case 'quote': {
                const quoteText = renderInline(block.text ?? block.content ?? '', options);
                const author = block.author
                    ? `<footer>— ${escapeHtml(block.author)}</footer>`
                    : '';
                parts.push({
                    startsSection: false,
                    html: `<blockquote><p>${quoteText}</p>${author}</blockquote>`
                });
                break;
            }
            case 'image': {
                const safeSrc = resolveAssetUrl(block.url || block.src || '', apiBase, siteRoot);
                if (!safeSrc) break;
                const alt = escapeHtml(block.alt || '');
                const caption = block.caption
                    ? `<figcaption>${renderInline(block.caption, options)}</figcaption>`
                    : '';
                parts.push({
                    startsSection: false,
                    html: `<figure class="detail-cover"><img src="${escapeHtml(safeSrc)}" alt="${alt}" loading="lazy">${caption}</figure>`
                });
                break;
            }
            case 'divider': {
                parts.push({
                    startsSection: false,
                    html: '<hr class="detail-divider">'
                });
                break;
            }
            default: {
                const text = String(block.text ?? block.content ?? '');
                if (text.trim()) {
                    parts.push({
                        startsSection: false,
                        html: `<p>${renderInline(text, options)}</p>`
                    });
                }
            }
        }
    }

    return {
        html: wrapIntoSections(parts),
        toc
    };
}

function parseFenceMeta(infoString) {
    const raw = String(infoString || '').trim();
    if (!raw) return { language: '', filename: '' };

    const titleMatch = raw.match(/\b(?:title|file|filename)=["']([^"']+)["']/i);
    if (titleMatch) {
        const lang = raw.replace(titleMatch[0], '').trim().split(/\s+/)[0] || '';
        return { language: lang, filename: titleMatch[1] };
    }

    const colonIdx = raw.indexOf(':');
    if (colonIdx > 0) {
        return {
            language: raw.slice(0, colonIdx).trim(),
            filename: raw.slice(colonIdx + 1).trim()
        };
    }

    return { language: raw.split(/\s+/)[0] || '', filename: '' };
}

function renderMarkdown(markdown, options = {}) {
    const { apiBase = '', siteRoot = '..' } = options;
    const cleanMd = stripYamlFrontmatter(markdown);
    const lines = cleanMd.replace(/\r\n?/g, '\n').split('\n');
    const toc = [];
    const usedIds = new Set();
    const parts = [];

    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) {
            i += 1;
            continue;
        }

        // Fenced code block ``` or ~~~
        const fenceMatch = trimmed.match(/^(```|~~~)(.*)$/);
        if (fenceMatch) {
            const fence = fenceMatch[1];
            const { language, filename } = parseFenceMeta(fenceMatch[2]);
            const codeLines = [];
            i += 1;
            while (i < lines.length && !lines[i].trim().startsWith(fence)) {
                codeLines.push(lines[i]);
                i += 1;
            }
            i += 1;
            parts.push({
                startsSection: false,
                html: renderCodeFrame(codeLines.join('\n'), language, filename)
            });
            continue;
        }

        // Horizontal rule
        if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
            parts.push({ startsSection: false, html: '<hr class="detail-divider">' });
            i += 1;
            continue;
        }

        // Headings (#, ##, ###, ####)
        const headingMatch = trimmed.match(/^(#{1,4})\s+(.+?)\s*#*$/);
        if (headingMatch) {
            const hashCount = headingMatch[1].length;
            const rawHeading = headingMatch[2].trim();
            const plainText = rawHeading.replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').trim();
            const level = hashCount <= 2 ? 2 : hashCount === 3 ? 3 : 4;
            const id = createUniqueHeadingId(plainText, usedIds);
            if (level === 2 || level === 3) {
                toc.push({ id, text: plainText, level });
            }
            parts.push({
                startsSection: level === 2,
                html: `<h${level} id="${escapeHtml(id)}">${renderInline(rawHeading, options)}</h${level}>`
            });
            i += 1;
            continue;
        }

        // Blockquote >
        if (trimmed.startsWith('>')) {
            const quoteLines = [];
            while (i < lines.length && lines[i].trim().startsWith('>')) {
                quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
                i += 1;
            }
            const quoteHtml = quoteLines
                .map(qLine => renderInline(qLine, options))
                .filter(Boolean)
                .join('<br>');
            parts.push({
                startsSection: false,
                html: `<blockquote><p>${quoteHtml}</p></blockquote>`
            });
            continue;
        }

        // Unordered list (- , * , + )
        if (/^[-*+]\s+/.test(trimmed)) {
            const items = [];
            while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
                items.push(lines[i].replace(/^\s*[-*+]\s+/, '').trim());
                i += 1;
            }
            const itemsHtml = items.map(item => `<li>${renderInline(item, options)}</li>`).join('');
            parts.push({ startsSection: false, html: `<ul>${itemsHtml}</ul>` });
            continue;
        }

        // Ordered list (1. , 2. )
        if (/^\d+\.\s+/.test(trimmed)) {
            const items = [];
            while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
                items.push(lines[i].replace(/^\s*\d+\.\s+/, '').trim());
                i += 1;
            }
            const itemsHtml = items.map(item => `<li>${renderInline(item, options)}</li>`).join('');
            parts.push({ startsSection: false, html: `<ol>${itemsHtml}</ol>` });
            continue;
        }

        // Standalone image line ![alt](url)
        const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
        if (imgMatch) {
            const safeSrc = resolveAssetUrl(imgMatch[2], apiBase, siteRoot);
            if (safeSrc) {
                const caption = imgMatch[3] ? `<figcaption>${escapeHtml(imgMatch[3])}</figcaption>` : '';
                parts.push({
                    startsSection: false,
                    html: `<figure class="detail-cover"><img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(imgMatch[1])}" loading="lazy">${caption}</figure>`
                });
            }
            i += 1;
            continue;
        }

        // Paragraph: collect contiguous prose lines
        const paraLines = [];
        while (i < lines.length) {
            const candidate = lines[i].trim();
            if (
                !candidate ||
                /^(```|~~~)/.test(candidate) ||
                /^(#{1,4})\s+/.test(candidate) ||
                candidate.startsWith('>') ||
                /^[-*+]\s+/.test(candidate) ||
                /^\d+\.\s+/.test(candidate) ||
                /^(?:-{3,}|\*{3,}|_{3,})$/.test(candidate)
            ) {
                break;
            }
            paraLines.push(candidate);
            i += 1;
        }
        const paragraphText = paraLines.join(' ');
        if (paragraphText) {
            parts.push({
                startsSection: false,
                html: `<p>${renderInline(paragraphText, options)}</p>`
            });
        }
    }

    return {
        html: wrapIntoSections(parts),
        toc
    };
}

/**
 * Renders structured CMS blocks or Markdown content into sanitized HTML plus TOC entries.
 */
export function renderPostContent(post, options = {}) {
    if (!post || typeof post !== 'object') {
        return { html: '', toc: [] };
    }

    if (Array.isArray(post.blocks) && post.blocks.length > 0) {
        return renderBlocks(post.blocks, options);
    }

    if (typeof post.content_markdown === 'string' && post.content_markdown.trim()) {
        return renderMarkdown(post.content_markdown, options);
    }

    if (typeof post.content_html === 'string' && post.content_html.trim()) {
        return {
            html: `<section class="detail-section">${sanitizeHtml(post.content_html, options)}</section>`,
            toc: []
        };
    }

    return { html: '', toc: [] };
}

/**
 * Filters blog posts by free-text query, category, and tag while excluding unpublished drafts.
 */
export function filterPosts(posts, filters = {}) {
    const list = Array.isArray(posts) ? posts : [];
    const query = normalizeTextForSearch(filters.query ?? filters.q ?? '').trim();
    const rawCategory = String(filters.category || '').trim().toLowerCase();
    const category = rawCategory && rawCategory !== 'all' && rawCategory !== 'todos' ? rawCategory : '';
    const rawTag = String(filters.tag || '').trim().toLowerCase();
    const tag = rawTag && rawTag !== 'all' && rawTag !== 'todos' ? rawTag : '';

    return list
        .filter(post => post && (!post.status || post.status === 'published'))
        .filter(post => {
            if (category && String(post.category || '').trim().toLowerCase() !== category) {
                return false;
            }
            if (tag) {
                const tags = Array.isArray(post.tags)
                    ? post.tags.map(t => String(t).trim().toLowerCase())
                    : [];
                if (!tags.includes(tag)) return false;
            }
            if (query) {
                const haystack = normalizeTextForSearch([
                    post.title,
                    post.excerpt,
                    post.category,
                    post.author,
                    ...(Array.isArray(post.tags) ? post.tags : [])
                ].filter(Boolean).join(' '));
                if (!haystack.includes(query)) return false;
            }
            return true;
        })
        .sort((a, b) => {
            const ta = new Date(a.published_at || a.created_at || 0).getTime() || 0;
            const tb = new Date(b.published_at || b.created_at || 0).getTime() || 0;
            return tb - ta;
        });
}
