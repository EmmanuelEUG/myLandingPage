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
    const hostname = locationObj && locationObj.hostname ? String(locationObj.hostname).toLowerCase() : '';
    const winObj = (documentObj && documentObj.defaultView)
        || (typeof window !== 'undefined' ? window : null);
    const globalConfigBase = winObj && winObj.__CMS_CONFIG__ && winObj.__CMS_CONFIG__.apiBase
        ? stripTrailingSlashes(winObj.__CMS_CONFIG__.apiBase)
        : '';
    if (globalConfigBase) {
        return globalConfigBase;
    }

    if (LOCAL_HOSTNAMES.has(hostname)) {
        return 'http://localhost:8080';
    }

    const metaEl = documentObj && typeof documentObj.querySelector === 'function'
        ? documentObj.querySelector('meta[name="cms-api-base"]')
        : null;
    const metaContent = metaEl && typeof metaEl.getAttribute === 'function'
        ? stripTrailingSlashes(metaEl.getAttribute('content'))
        : '';
    if (metaContent) {
        return metaContent;
    }

    return '';
}

/**
 * Resolves a site-root-relative path ("./img/..."), CMS media path ("/media/..."),
 * or allowlisted URL cleanly for both root pages and nested subviews.
 */
export function resolveAssetUrl(rawUrl, apiBase = '', siteRoot = '.') {
    const value = String(rawUrl || '')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim();
    if (!value || value.startsWith('//')) return '';

    const cleanRoot = String(siteRoot || '.').replace(/\/+$/, '');
    const compact = value.replace(/[\u0000-\u0020]+/g, '');

    if (/^https?:\/\//i.test(value)) {
        return value;
    }

    if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(value)) {
        return value;
    }

    if (value.startsWith('/media/')) {
        const cleanApi = stripTrailingSlashes(apiBase);
        return cleanApi ? `${cleanApi}${value}` : `${cleanRoot}${value}`;
    }

    if (value.startsWith('./')) {
        return cleanRoot === '.' ? value : `${cleanRoot}/${value.slice(2)}`;
    }

    if (value.startsWith('/') || value.startsWith('#')) {
        return value;
    }

    const beforeDelimiters = compact.split(/[/?#]/, 1)[0];
    if (!beforeDelimiters.includes(':')) {
        return value;
    }

    return '';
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
