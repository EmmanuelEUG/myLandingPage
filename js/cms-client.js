import { resolveApiBase } from './cms-config.js';

const fallbackResults = new WeakSet();

export function isFallbackResult(value) {
    return Boolean(value && typeof value === 'object' && fallbackResults.has(value));
}

function resolveDefaultFallbackBase() {
    try {
        return new URL('..', import.meta.url).href.replace(/\/+$/, '');
    } catch {
        return '.';
    }
}

async function fetchJsonWithTimeout(fetchImpl, url, timeoutMs) {
    const hasAbort = typeof AbortController !== 'undefined';
    const controller = hasAbort ? new AbortController() : null;
    let timerId = null;

    try {
        const fetchPromise = fetchImpl(url, controller ? { signal: controller.signal } : {});
        const timeoutPromise = new Promise((_, reject) => {
            timerId = setTimeout(() => {
                if (controller) controller.abort();
                reject(new Error(`Request timed out after ${timeoutMs}ms: ${url}`));
            }, timeoutMs);
        });

        const response = await Promise.race([fetchPromise, timeoutPromise]);
        if (!response || !response.ok) {
            const status = response ? response.status : 'unknown';
            throw new Error(`HTTP ${status} fetching ${url}`);
        }
        return await response.json();
    } finally {
        if (timerId !== null) clearTimeout(timerId);
    }
}

function filterFallbackPosts(posts, params = {}) {
    const category = String(params.category || '').trim().toLowerCase();
    const tag = String(params.tag || '').trim().toLowerCase();
    const q = String(params.q || '').trim().toLowerCase();

    const filtered = (Array.isArray(posts) ? posts : [])
        .filter(post => !post.status || post.status === 'published')
        .filter(post => {
            if (category && String(post.category || '').toLowerCase() !== category) {
                return false;
            }
            if (tag) {
                const tags = Array.isArray(post.tags) ? post.tags.map(t => String(t).toLowerCase()) : [];
                if (!tags.includes(tag)) return false;
            }
            if (q) {
                const haystack = [
                    post.title,
                    post.excerpt,
                    post.category,
                    ...(Array.isArray(post.tags) ? post.tags : [])
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        })
        .sort((a, b) => new Date(b.published_at || 0).getTime() - new Date(a.published_at || 0).getTime());

    const offset = Number.isFinite(Number(params.offset)) ? Math.max(0, Number(params.offset)) : 0;
    const limit = Number.isFinite(Number(params.limit)) && Number(params.limit) > 0
        ? Number(params.limit)
        : filtered.length;
    return filtered.slice(offset, offset + limit);
}

/**
 * Creates a resilient CMS client that queries cms-api first and automatically
 * falls back to static data/*.json snapshots on timeout, network, or HTTP errors.
 */
export function createCmsClient(options = {}) {
    const apiBase = options.apiBase !== undefined
        ? String(options.apiBase || '').replace(/\/+$/, '')
        : resolveApiBase();
    const fetchImpl = options.fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
    const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : 2500;
    const fallbackBase = String(options.fallbackBase ?? resolveDefaultFallbackBase()).replace(/\/+$/, '');

    if (typeof fetchImpl !== 'function') {
        throw new Error('createCmsClient requires a fetch implementation');
    }

    async function requestWithFallback(apiPath, fallbackPath, transformFallback) {
        if (apiBase) {
            try {
                return await fetchJsonWithTimeout(fetchImpl, `${apiBase}${apiPath}`, timeoutMs);
            } catch {
                // Automatic fallback to local JSON snapshot
            }
        }
        const fallbackData = await fetchJsonWithTimeout(
            fetchImpl,
            `${fallbackBase}/${fallbackPath.replace(/^\/+/, '')}`,
            Math.max(timeoutMs, 5000)
        );
        const result = transformFallback ? transformFallback(fallbackData) : fallbackData;
        if (result && typeof result === 'object') {
            fallbackResults.add(result);
        }
        return result;
    }

    return {
        apiBase,
        fallbackBase,

        async getPortfolio() {
            return requestWithFallback('/api/v1/portfolio', 'data/portfolio.json');
        },

        async listPosts(params = {}) {
            const query = new URLSearchParams();
            if (params.category) query.set('category', params.category);
            if (params.tag) query.set('tag', params.tag);
            if (params.q) query.set('q', params.q);
            if (params.limit) query.set('limit', String(params.limit));
            if (params.offset) query.set('offset', String(params.offset));
            const qs = query.toString();
            const apiPath = `/api/v1/posts${qs ? `?${qs}` : '?status=published'}`;

            const data = await requestWithFallback(
                apiPath,
                'data/blog-posts.json',
                posts => filterFallbackPosts(posts, params)
            );
            return Array.isArray(data) ? data : (Array.isArray(data?.items) ? data.items : []);
        },

        async getPostBySlug(slug) {
            if (!slug) return null;
            return requestWithFallback(
                `/api/v1/posts/${encodeURIComponent(slug)}`,
                'data/blog-posts.json',
                posts => (Array.isArray(posts)
                    ? posts.find(p => p.slug === slug && (!p.status || p.status === 'published')) || null
                    : null)
            );
        },

        async getProjectBySlug(slug) {
            if (!slug) return null;
            return requestWithFallback(
                `/api/v1/projects/${encodeURIComponent(slug)}`,
                'data/portfolio.json',
                portfolio => (Array.isArray(portfolio?.projects)
                    ? portfolio.projects.find(p => p.slug === slug && p.visible !== false) || null
                    : null)
            );
        },

        async getEventBySlug(slug) {
            if (!slug) return null;
            return requestWithFallback(
                `/api/v1/events/${encodeURIComponent(slug)}`,
                'data/portfolio.json',
                portfolio => (Array.isArray(portfolio?.events)
                    ? portfolio.events.find(e => e.slug === slug && e.visible !== false) || null
                    : null)
            );
        }
    };
}
