import { escapeHtml, resolveApiBase, resolveAssetUrl } from './cms-config.js';
import { createCmsClient } from './cms-client.js';
import { filterPosts, renderPostContent } from './blog-renderer.js';

function formatBlogDate(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    try {
        return new Intl.DateTimeFormat('es-MX', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        }).format(date).toUpperCase();
    } catch {
        return String(isoString).slice(0, 10);
    }
}

function callRefreshAnimations(win) {
    if (win && typeof win.refreshPortfolioAnimations === 'function') {
        win.refreshPortfolioAnimations();
    }
}

function countStaticFallbackCards(gridEl) {
    if (!gridEl) return 0;
    if (typeof gridEl.querySelectorAll === 'function') {
        const cards = gridEl.querySelectorAll('.post-card');
        if (cards && cards.length > 0) return cards.length;
    }
    if (gridEl.children && gridEl.children.length > 0) {
        let count = 0;
        for (const child of Array.from(gridEl.children)) {
            if (child && child.classList && typeof child.classList.contains === 'function' && child.classList.contains('post-card')) {
                count += 1;
            }
        }
        if (count > 0) return count;
    }
    if (typeof gridEl.innerHTML === 'string') {
        const classAttrs = gridEl.innerHTML.match(/\bclass\s*=\s*(?:"[^"]*"|'[^']*')/gi) || [];
        let count = 0;
        for (const attr of classAttrs) {
            const valMatch = attr.match(/["']([^"']*)["']/);
            if (valMatch && valMatch[1].trim().split(/\s+/).includes('post-card')) {
                count += 1;
            }
        }
        if (count > 0) return count;
    }
    return 0;
}

export function parseMarkdownDocument(rawText, slug = '') {
    const raw = String(rawText || '');
    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!fmMatch) {
        return {
            slug,
            title: slug || 'Artículo técnico',
            content_markdown: raw,
            status: 'published',
            show_toc: true
        };
    }

    const meta = {};
    for (const line of fmMatch[1].split(/\r?\n/)) {
        const idx = line.indexOf(':');
        if (idx <= 0) continue;
        const key = line.slice(0, idx).trim();
        let val = line.slice(idx + 1).trim();

        if (val.startsWith('[') && val.endsWith(']')) {
            meta[key] = val
                .slice(1, -1)
                .split(',')
                .map(s => s.trim().replace(/^['"]|['"]$/g, ''))
                .filter(Boolean);
        } else if (val === 'true' || val === 'false') {
            meta[key] = val === 'true';
        } else if (/^\d+$/.test(val)) {
            meta[key] = Number(val);
        } else {
            meta[key] = val.replace(/^['"]|['"]$/g, '');
        }
    }

    return {
        slug: meta.slug || slug,
        title: meta.title || slug || 'Artículo técnico',
        excerpt: meta.excerpt || '',
        category: meta.category || 'Ingeniería',
        tags: Array.isArray(meta.tags) ? meta.tags : [],
        author: meta.author || 'Emmanuel Urbina Guerrero',
        cover_image: meta.cover_image || '',
        reading_time_min: Number(meta.reading_time_min) || 5,
        show_toc: meta.show_toc !== false,
        published_at: meta.published_at || '',
        seo_title: meta.seo_title || '',
        seo_description: meta.seo_description || '',
        status: meta.status || 'published',
        content_markdown: fmMatch[2].trim()
    };
}

function renderBlogCard(post, apiBase) {
    const href = `./post.html?slug=${encodeURIComponent(post.slug || '')}`;
    const coverUrl = resolveAssetUrl(post.cover_image || '', apiBase, '..');
    const coverHtml = coverUrl
        ? `<div class="post-card-cover"><img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(post.title || '')}" loading="lazy"></div>`
        : '';
    const dateIso = post.published_at || post.created_at || '';
    const dateLabel = formatBlogDate(dateIso);
    const readingMin = Number(post.reading_time_min) || 4;
    const tags = Array.isArray(post.tags) ? post.tags.slice(0, 3) : [];
    const tagSummary = tags.length > 0 ? ` · ${escapeHtml(tags.join(' · '))}` : '';

    return `<a class="post-card" href="${escapeHtml(href)}">
        <div>
            ${coverHtml}
            <div class="post-card-meta">
                <span>${escapeHtml(post.category || 'Ingeniería')}</span>
                <time datetime="${escapeHtml(dateIso)}">${escapeHtml(dateLabel)}</time>
            </div>
            <h3>${escapeHtml(post.title || 'Artículo sin título')}</h3>
            <p>${escapeHtml(post.excerpt || '')}</p>
        </div>
        <div class="post-card-footer">
            <span class="post-card-reading">${readingMin} min de lectura${tagSummary}</span>
            <span class="post-card-arrow" aria-hidden="true">↗</span>
        </div>
    </a>`;
}

function renderCategoryPills(posts, activeCategory, activeTag) {
    const categories = [];
    for (const post of posts) {
        const cat = String(post?.category || '').trim();
        if (cat && !categories.some(c => c.toLowerCase() === cat.toLowerCase())) {
            categories.push(cat);
        }
    }

    const pills = [
        { key: 'all', label: `Todos (${posts.length})` },
        ...categories.map(cat => ({ key: cat, label: cat }))
    ];

    const pillsHtml = pills.map(pill => {
        const isActive = pill.key === 'all'
            ? !activeCategory || activeCategory === 'all'
            : pill.key.toLowerCase() === activeCategory.toLowerCase();
        return `<button class="filter-pill${isActive ? ' is-active' : ''}" type="button" data-category="${escapeHtml(pill.key)}" aria-pressed="${isActive ? 'true' : 'false'}">${escapeHtml(pill.label)}</button>`;
    }).join('');

    const tagResetHtml = activeTag
        ? `<button class="filter-pill is-active" type="button" data-clear-tag="true" aria-pressed="true">#${escapeHtml(activeTag)} ×</button>`
        : '';

    return `${pillsHtml}${tagResetHtml}`;
}

export async function hydrateBlogIndexPage(
    client,
    documentObj = typeof document !== 'undefined' ? document : null,
    windowObj = typeof window !== 'undefined' ? window : null
) {
    if (!client || !documentObj) return [];

    const gridEl = documentObj.querySelector('#blog-grid');
    if (!gridEl) return [];

    const pillsContainer = documentObj.querySelector('.filter-pills');
    const searchInput = documentObj.querySelector('.blog-search-input');
    const countEl = documentObj.querySelector('.blog-count');
    const apiBase = client.apiBase || '';

    const searchParams = new URLSearchParams((windowObj && windowObj.location && windowObj.location.search) || '');
    const state = {
        category: searchParams.get('category') || 'all',
        tag: searchParams.get('tag') || '',
        query: searchParams.get('q') || ''
    };

    if (searchInput && state.query) {
        searchInput.value = state.query;
    }

    let posts = [];
    let listPostsFailed = false;
    try {
        const fetched = await client.listPosts();
        posts = Array.isArray(fetched) ? fetched : [];
    } catch {
        listPostsFailed = true;
        posts = [];
    }

    const fallbackCardCount = listPostsFailed ? countStaticFallbackCards(gridEl) : 0;
    if (listPostsFailed && fallbackCardCount > 0) {
        if (countEl) {
            countEl.textContent = fallbackCardCount === 1 ? '1 artículo' : `${fallbackCardCount} artículos`;
        }
        callRefreshAnimations(windowObj);
        return [];
    }

    const publishedPosts = filterPosts(posts, {});

    const renderView = () => {
        if (pillsContainer) {
            pillsContainer.innerHTML = renderCategoryPills(publishedPosts, state.category, state.tag);
        }

        const filtered = filterPosts(publishedPosts, state);

        if (countEl) {
            countEl.textContent = filtered.length === 1 ? '1 artículo' : `${filtered.length} artículos`;
        }

        if (filtered.length === 0) {
            gridEl.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;">
                <p>No encontramos artículos que coincidan con los filtros actuales.</p>
                <button class="filter-pill" type="button" data-reset-filters="true" style="margin-top: 12px;">Restablecer filtros</button>
            </div>`;
        } else {
            gridEl.innerHTML = filtered.map(post => renderBlogCard(post, apiBase)).join('');
        }

        callRefreshAnimations(windowObj);
    };

    if (pillsContainer && typeof pillsContainer.addEventListener === 'function') {
        pillsContainer.addEventListener('click', event => {
            const btn = event.target && typeof event.target.closest === 'function'
                ? event.target.closest('button')
                : event.target;
            if (!btn || typeof btn.getAttribute !== 'function') return;

            if (btn.getAttribute('data-clear-tag')) {
                state.tag = '';
                renderView();
                return;
            }
            const nextCat = btn.getAttribute('data-category');
            if (nextCat !== null) {
                state.category = nextCat;
                renderView();
            }
        });
    }

    if (typeof gridEl.addEventListener === 'function') {
        gridEl.addEventListener('click', event => {
            const btn = event.target && typeof event.target.closest === 'function'
                ? event.target.closest('button[data-reset-filters]')
                : null;
            if (!btn) return;
            state.category = 'all';
            state.tag = '';
            state.query = '';
            if (searchInput) searchInput.value = '';
            renderView();
        });
    }

    if (searchInput && typeof searchInput.addEventListener === 'function') {
        searchInput.addEventListener('input', () => {
            state.query = searchInput.value || '';
            renderView();
        });
    }

    renderView();
    return publishedPosts;
}

function renderMissingPost(slug) {
    const detailMsg = slug
        ? `No encontramos el artículo "${escapeHtml(slug)}" en el Dev Blog.`
        : 'Selecciona un artículo desde la bitácora para leerlo completo.';

    return `<header class="detail-hero">
        <p class="eyebrow">DEV BLOG · NO DISPONIBLE</p>
        <h1 class="detail-title">Artículo <span>no encontrado</span></h1>
        <p class="detail-lede">${detailMsg}</p>
        <div class="detail-meta-bar">
            <div class="detail-actions">
                <a class="button button-primary" href="./index.html">Ver todos los artículos <span aria-hidden="true">↗</span></a>
            </div>
        </div>
    </header>`;
}

let activeTocObserver = null;

function bindTocActiveTracking(documentObj, windowObj, toc) {
    if (activeTocObserver && typeof activeTocObserver.disconnect === 'function') {
        activeTocObserver.disconnect();
        activeTocObserver = null;
    }

    if (!documentObj || !windowObj || typeof windowObj.IntersectionObserver !== 'function' || toc.length === 0) {
        return;
    }

    const links = Array.from(documentObj.querySelectorAll('.toc-rail nav a'));
    if (links.length === 0) return;

    const setActive = id => {
        for (const link of links) {
            const href = link.getAttribute('href') || '';
            link.classList.toggle('is-active', href === `#${id}`);
        }
    };

    setActive(toc[0].id);

    const observer = new windowObj.IntersectionObserver(
        entries => {
            for (const entry of entries) {
                if (entry.isIntersecting && entry.target && entry.target.id) {
                    setActive(entry.target.id);
                    break;
                }
            }
        },
        { rootMargin: '-20% 0px -65% 0px', threshold: 0 }
    );
    activeTocObserver = observer;

    for (const item of toc) {
        const headingEl = documentObj.getElementById(item.id);
        if (headingEl) observer.observe(headingEl);
    }
}

async function tryFetchMarkdownFallback(slug, windowObj) {
    if (!slug) return null;
    const fetchFn = (windowObj && typeof windowObj.fetch === 'function' && windowObj.fetch.bind(windowObj))
        || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    if (!fetchFn) return null;

    try {
        const res = await fetchFn(`./posts/${encodeURIComponent(slug)}.md`);
        if (!res || !res.ok) return null;
        const text = await res.text();
        return parseMarkdownDocument(text, slug);
    } catch {
        return null;
    }
}

export async function hydrateBlogPostPage(
    client,
    documentObj = typeof document !== 'undefined' ? document : null,
    windowObj = typeof window !== 'undefined' ? window : null
) {
    if (!client || !documentObj) return null;

    const rootEl = documentObj.querySelector('#blog-post-root');
    if (!rootEl) return null;

    const mainEl = documentObj.querySelector('main[data-blog-view="post"]');
    const search = (windowObj && windowObj.location && windowObj.location.search) || '';
    const slug = new URLSearchParams(search).get('slug') || '';
    const apiBase = client.apiBase || '';

    if (mainEl && typeof mainEl.setAttribute === 'function') {
        mainEl.setAttribute('data-entity-slug', slug || 'index');
    }

    if (!slug) {
        rootEl.innerHTML = renderMissingPost('');
        callRefreshAnimations(windowObj);
        return null;
    }

    let post = null;
    try {
        post = await client.getPostBySlug(slug);
    } catch {
        post = null;
    }

    const needsMdContent = !post || (
        (!Array.isArray(post.blocks) || post.blocks.length === 0) &&
        !String(post.content_markdown || '').trim() &&
        !String(post.content_html || '').trim()
    );

    if (needsMdContent) {
        const mdPost = await tryFetchMarkdownFallback(slug, windowObj);
        if (mdPost) {
            post = post ? { ...mdPost, ...post, content_markdown: mdPost.content_markdown } : mdPost;
        }
    }

    if (!post) {
        rootEl.innerHTML = renderMissingPost(slug);
        callRefreshAnimations(windowObj);
        return null;
    }

    const seoTitle = post.seo_title || `${post.title} | Dev Blog · Emmanuel Urbina`;
    documentObj.title = seoTitle;

    const metaDesc = documentObj.querySelector('meta[name="description"]');
    if (metaDesc && typeof metaDesc.setAttribute === 'function') {
        metaDesc.setAttribute('content', post.seo_description || post.excerpt || '');
    }

    const { html, toc } = renderPostContent(post, { apiBase, siteRoot: '..' });
    const showToc = post.show_toc !== false && toc.length > 0;
    const gridClass = showToc ? 'detail-grid' : 'detail-grid is-single';
    const dateLabel = formatBlogDate(post.published_at || post.created_at);
    const readingMin = Number(post.reading_time_min) || 4;
    const eyebrowParts = [
        post.category || 'Ingeniería',
        dateLabel,
        `${readingMin} min de lectura`
    ].filter(Boolean);

    const tags = Array.isArray(post.tags) ? post.tags : [];
    const pillsHtml = [
        post.author ? `<span class="tech-pill is-accent">${escapeHtml(post.author)}</span>` : '',
        ...tags.map(tag => `<a class="tech-pill" href="./index.html?tag=${encodeURIComponent(tag)}">#${escapeHtml(tag)}</a>`)
    ].filter(Boolean).join('');

    const coverUrl = resolveAssetUrl(post.cover_image || '', apiBase, '..');
    const coverHtml = coverUrl
        ? `<div class="detail-cover"><img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(post.title || '')}"></div>`
        : '';

    const tocHtml = showToc
        ? `<aside class="toc-rail" aria-label="Tabla de contenido">
            <p class="toc-rail-title">EN ESTE ARTÍCULO</p>
            <nav>
                ${toc.map(item => `<a href="#${escapeHtml(item.id)}"${item.level === 3 ? ' class="toc-level-3"' : ''}>${escapeHtml(item.text)}</a>`).join('')}
            </nav>
        </aside>`
        : '';

    rootEl.innerHTML = `<header class="detail-hero">
        <p class="eyebrow">${escapeHtml(eyebrowParts.join(' · '))}</p>
        <h1 class="detail-title">${escapeHtml(post.title || '')}</h1>
        ${post.excerpt ? `<p class="detail-lede">${escapeHtml(post.excerpt)}</p>` : ''}
        <div class="detail-meta-bar">
            <div class="tech-pill-list">${pillsHtml}</div>
            <div class="detail-actions">
                <a class="text-link" href="./index.html">Más artículos <span aria-hidden="true">↗</span></a>
            </div>
        </div>
        ${coverHtml}
    </header>
    <div class="${gridClass}">
        <article class="detail-main">${html}</article>
        ${tocHtml}
    </div>`;

    if (showToc) {
        bindTocActiveTracking(documentObj, windowObj, toc);
    }

    callRefreshAnimations(windowObj);
    return post;
}

function initBlogBrowser() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const mainEl = document.querySelector('main[data-blog-view]');
    if (!mainEl) return;

    const view = mainEl.getAttribute('data-blog-view');
    if (view === 'post') {
        const slug = new URLSearchParams(window.location.search || '').get('slug') || '';
        if (slug) {
            mainEl.setAttribute('data-entity-slug', slug);
        }
    }

    const run = async () => {
        try {
            const client = createCmsClient({ apiBase: resolveApiBase(window.location, document) });
            if (view === 'index') {
                await hydrateBlogIndexPage(client, document, window);
            } else if (view === 'post') {
                await hydrateBlogPostPage(client, document, window);
            }
        } catch {
            // Keep resilient static fallback UI visible
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
        run();
    }
}

initBlogBrowser();
