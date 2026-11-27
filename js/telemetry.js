import { resolveApiBase } from './cms-config.js';

const SESSION_KEY = 'eu_telemetry_sid';

function generateSessionId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `sid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function getOrCreateSessionId(windowObj) {
    try {
        const storage = windowObj && windowObj.sessionStorage;
        if (storage && typeof storage.getItem === 'function') {
            const existing = storage.getItem(SESSION_KEY);
            if (existing) return existing;
            const created = generateSessionId();
            if (typeof storage.setItem === 'function') {
                storage.setItem(SESSION_KEY, created);
            }
            return created;
        }
    } catch {
        // Ignore storage errors in private browsing or restricted contexts
    }
    return generateSessionId();
}

function resolvePageEntity(documentObj, windowObj) {
    const pathname = (windowObj && windowObj.location && windowObj.location.pathname) || '/';
    const search = (windowObj && windowObj.location && windowObj.location.search) || '';
    const slugParam = new URLSearchParams(search).get('slug') || '';

    const entityEl = documentObj && typeof documentObj.querySelector === 'function'
        ? documentObj.querySelector('main[data-entity-type]')
        : null;
    if (entityEl && typeof entityEl.getAttribute === 'function') {
        const type = entityEl.getAttribute('data-entity-type');
        const slug = entityEl.getAttribute('data-entity-slug') || slugParam || 'index';
        if (type) return { content_type: type, content_slug: slug };
    }

    const viewEl = documentObj && typeof documentObj.querySelector === 'function'
        ? documentObj.querySelector('main[data-detail-view]')
        : null;
    if (viewEl && typeof viewEl.getAttribute === 'function') {
        const kind = viewEl.getAttribute('data-detail-view');
        if (kind) return { content_type: kind, content_slug: slugParam || 'view' };
    }

    if (pathname.includes('/blog/')) {
        return { content_type: 'blog', content_slug: slugParam || 'index' };
    }
    if (pathname.includes('/projects/')) {
        const fileSlug = pathname.split('/').pop()?.replace(/\.html$/, '') || '';
        return { content_type: 'project', content_slug: slugParam || fileSlug || 'index' };
    }
    if (pathname.includes('/events/')) {
        const fileSlug = pathname.split('/').pop()?.replace(/\.html$/, '') || '';
        return { content_type: 'event', content_slug: slugParam || fileSlug || 'index' };
    }

    return { content_type: 'landing', content_slug: 'home' };
}

function sendTelemetrySilently(endpoint, payload, windowObj) {
    const body = JSON.stringify(payload);
    const nav = windowObj && windowObj.navigator;
    let beaconDispatched = false;

    if (nav && typeof nav.sendBeacon === 'function') {
        try {
            const beaconBody = typeof Blob !== 'undefined'
                ? new Blob([body], { type: 'application/json' })
                : body;
            beaconDispatched = Boolean(nav.sendBeacon(endpoint, beaconBody));
        } catch {
            beaconDispatched = false;
        }
    }

    if (beaconDispatched) return;

    const fetchFn = (windowObj && typeof windowObj.fetch === 'function' && windowObj.fetch.bind(windowObj))
        || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    if (!fetchFn) return;

    try {
        const result = fetchFn(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
            keepalive: true
        });
        if (result && typeof result.catch === 'function') {
            result.catch(() => {});
        }
    } catch {
        // Silent failure: telemetry must never disrupt user navigation
    }
}

/**
 * Tracks pageview and dwell time toward /api/v1/telemetry/collect with silent error handling.
 */
export function trackPageTelemetry(
    apiBase = undefined,
    documentObj = typeof document !== 'undefined' ? document : null,
    windowObj = typeof window !== 'undefined' ? window : null
) {
    try {
        const resolvedBase = apiBase !== undefined
            ? String(apiBase || '').replace(/\/+$/, '')
            : resolveApiBase(windowObj?.location, documentObj);

        if (!resolvedBase || !documentObj || !windowObj) {
            return;
        }

        const endpoint = `${resolvedBase}/api/v1/telemetry/collect`;
        const page_path = (windowObj.location && windowObj.location.pathname) || '/';
        const { content_type, content_slug } = resolvePageEntity(documentObj, windowObj);
        const session_id = getOrCreateSessionId(windowObj);
        const referrer = documentObj.referrer || '';
        const startedAt = Date.now();
        let dwellSent = false;

        const buildPayload = (eventType, dwellSec, isBounce) => ({
            page_path,
            content_type,
            content_slug,
            session_id,
            event_type: eventType,
            dwell_time_sec: dwellSec,
            is_bounce: isBounce,
            referrer
        });

        sendTelemetrySilently(endpoint, buildPayload('pageview', 0, true), windowObj);

        const flushDwell = () => {
            if (dwellSent) return;
            dwellSent = true;
            const dwellSec = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
            const isBounce = dwellSec < 10;
            sendTelemetrySilently(endpoint, buildPayload('dwell', dwellSec, isBounce), windowObj);
        };

        if (typeof windowObj.addEventListener === 'function') {
            windowObj.addEventListener('pagehide', flushDwell, { once: true });
        }
        if (typeof documentObj.addEventListener === 'function') {
            documentObj.addEventListener('visibilitychange', () => {
                if (documentObj.visibilityState === 'hidden') {
                    flushDwell();
                }
            });
        }
    } catch {
        // Telemetry never throws uncaught exceptions
    }
}

function initTelemetryBrowser() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const run = () => trackPageTelemetry(undefined, document, window);

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
        run();
    }
}

initTelemetryBrowser();
