const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1']);

function stripTrailingSlashes(url) {
    return String(url || '').trim().replace(/\/+$/, '');
}

/**
 * Resolves the CMS API base URL at runtime:
 * 1. <meta name="cms-api-base" content="...">
 * 2. window.__CMS_CONFIG__.apiBase
 * 3. http://localhost:8080 when running on localhost / 127.0.0.1
 * 4. "" on unconfigured static origins to avoid probing localhost
 */
export function resolveApiBase(
    locationObj = typeof window !== 'undefined' ? window.location : null,
    documentObj = typeof document !== 'undefined' ? document : null
) {
    const metaEl = documentObj && typeof documentObj.querySelector === 'function'
        ? documentObj.querySelector('meta[name="cms-api-base"]')
        : null;
    const metaContent = metaEl && typeof metaEl.getAttribute === 'function'
        ? stripTrailingSlashes(metaEl.getAttribute('content'))
        : '';
    if (metaContent) {
        return metaContent;
    }

    const winObj = (documentObj && documentObj.defaultView)
        || (typeof window !== 'undefined' ? window : null);
    const globalConfigBase = winObj && winObj.__CMS_CONFIG__ && winObj.__CMS_CONFIG__.apiBase
        ? stripTrailingSlashes(winObj.__CMS_CONFIG__.apiBase)
        : '';
    if (globalConfigBase) {
        return globalConfigBase;
    }

    const hostname = locationObj && locationObj.hostname ? String(locationObj.hostname).toLowerCase() : '';
    if (LOCAL_HOSTNAMES.has(hostname)) {
        return 'http://localhost:8080';
    }

    return '';
}

/**
 * Resolves a site-root-relative path ("./img/..."), CMS media path ("/media/..."),
 * or absolute URL cleanly for both root pages and nested subviews.
 */
export function resolveAssetUrl(rawUrl, apiBase = '', siteRoot = '.') {
    const value = String(rawUrl || '').trim();
    if (!value) return '';

    const lower = value.toLowerCase();
    if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/html')) {
        return '';
    }

    if (/^https?:\/\//i.test(value)) {
        return value;
    }

    if (value.startsWith('/media/')) {
        const cleanApi = stripTrailingSlashes(apiBase);
        return cleanApi ? `${cleanApi}${value}` : `${siteRoot.replace(/\/+$/, '')}${value}`;
    }

    if (value.startsWith('./')) {
        const cleanRoot = String(siteRoot || '.').replace(/\/+$/, '');
        return cleanRoot === '.' ? value : `${cleanRoot}/${value.slice(2)}`;
    }

    return value;
}

/**
 * Escapes untrusted text for safe HTML interpolation.
 */
export function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
