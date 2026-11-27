import { escapeHtml, resolveApiBase, resolveAssetUrl } from './cms-config.js';
import { createCmsClient, isFallbackResult } from './cms-client.js';
import { renderProjectArtMarkup } from './landing-hydrate.js';

function renderMissingState(kind, slug) {
    const isProject = kind === 'project';
    const backHref = isProject ? '../index.html#trabajo' : '../index.html#trayectoria';
    const label = isProject ? 'PROYECTO' : 'EVENTO';
    const msg = slug
        ? `No encontramos el ${isProject ? 'proyecto' : 'evento'} "${escapeHtml(slug)}" en el catálogo publicado.`
        : `Especifica un parámetro ?slug= válido en la URL para cargar este ${isProject ? 'proyecto' : 'evento'}.`;

    return `<header class="detail-hero">
        <p class="eyebrow">${label} · NO DISPONIBLE</p>
        <h1 class="detail-title">Elemento <span>no encontrado</span></h1>
        <p class="detail-lede">${msg}</p>
        <div class="detail-meta-bar">
            <div class="detail-actions">
                <a class="button button-primary" href="${backHref}">Volver al portafolio <span aria-hidden="true">↗</span></a>
            </div>
        </div>
    </header>`;
}

function renderDynamicProject(project, apiBase) {
    const stack = Array.isArray(project.stack_tags) ? project.stack_tags : [];
    const pillsHtml = [
        project.subtitle ? `<span class="tech-pill is-accent">${escapeHtml(project.subtitle)}</span>` : '',
        ...stack.map(tag => `<span class="tech-pill">${escapeHtml(tag)}</span>`)
    ].filter(Boolean).join('');

    const repoLinks = Array.isArray(project.repo_links) ? project.repo_links : [];
    const actions = [];
    if (project.demo_url) {
        actions.push(`<a class="button button-primary" href="${escapeHtml(resolveAssetUrl(project.demo_url, apiBase, '..'))}" target="_blank" rel="noreferrer">Ver Demo En Vivo <span aria-hidden="true">↗</span></a>`);
    }
    repoLinks.forEach((repo, idx) => {
        if (!repo || !repo.url) return;
        const cls = idx === 0 && !project.demo_url ? 'button button-primary' : 'text-link';
        const icon = cls === 'text-link'
            ? `<img src="../img/githuplogo.png" alt="" width="18" height="18"> `
            : '';
        actions.push(`<a class="${cls}" href="${escapeHtml(resolveAssetUrl(repo.url, apiBase, '..'))}" target="_blank" rel="noreferrer">${icon}${escapeHtml(repo.label || 'Ver en GitHub')} <span aria-hidden="true">↗</span></a>`);
    });

    const artHtml = renderProjectArtMarkup(project, 0, apiBase, '..')
        .replace('class="project-art ', 'style="margin-top: 28px;" class="project-art ');

    return `<header class="detail-hero">
        <p class="eyebrow">${escapeHtml(project.category_tag || 'PROYECTO · PORTAFOLIO')}</p>
        <h1 class="detail-title">${escapeHtml(project.title)}</h1>
        <p class="detail-lede">${escapeHtml(project.summary || '')}</p>
        <div class="detail-meta-bar">
            <div class="tech-pill-list">${pillsHtml}</div>
            <div class="detail-actions">${actions.join('')}</div>
        </div>
        ${artHtml}
    </header>
    <div class="detail-grid is-single">
        <div class="detail-main">
            <section class="detail-section">
                <h2>Resumen de Ingeniería</h2>
                <p>${escapeHtml(project.summary || '')}</p>
                ${project.subtitle ? `<div class="callout-box"><strong>DESTACADO</strong><p>${escapeHtml(project.subtitle)}</p></div>` : ''}
            </section>
        </div>
    </div>`;
}

function renderDynamicEvent(evt, apiBase) {
    const imgUrl = resolveAssetUrl(evt.image_url || '', apiBase, '..');
    const visualHtml = imgUrl
        ? `<div class="detail-cover"><img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(evt.title)}"></div>`
        : `<div class="event-cosmic-art"><span class="event-cosmic-badge">${escapeHtml(evt.badge || evt.title)}</span></div>`;

    return `<header class="detail-hero">
        <p class="eyebrow">EVENTO · ${escapeHtml(evt.location_year || 'TRAYECTORIA')}</p>
        <h1 class="detail-title">${escapeHtml(evt.title)}</h1>
        <p class="detail-lede">${escapeHtml(evt.summary || '')}</p>
        <div class="detail-meta-bar">
            <div class="tech-pill-list">
                ${evt.badge ? `<span class="tech-pill is-accent">${escapeHtml(evt.badge)}</span>` : ''}
                ${evt.location_year ? `<span class="tech-pill">${escapeHtml(evt.location_year)}</span>` : ''}
            </div>
            <div class="detail-actions">
                <a class="button button-primary" href="../index.html#trayectoria">Explorar trayectoria <span aria-hidden="true">↗</span></a>
            </div>
        </div>
        ${visualHtml}
    </header>
    <div class="detail-grid is-single">
        <div class="detail-main">
            <section class="detail-section">
                <h2>Contexto y Aprendizajes</h2>
                <p>${escapeHtml(evt.summary || '')}</p>
            </section>
        </div>
    </div>`;
}

function callRefreshAnimations(win) {
    if (win && typeof win.refreshPortfolioAnimations === 'function') {
        win.refreshPortfolioAnimations();
    }
}

/**
 * Hydrates dynamic detail templates (projects/view.html, events/view.html)
 * and syncs static entity pages with live CMS updates when available.
 */
export async function hydrateDetailPage(
    client,
    documentObj = typeof document !== 'undefined' ? document : null,
    windowObj = typeof window !== 'undefined' ? window : null
) {
    if (!client || !documentObj) return null;

    const mainEl = documentObj.querySelector('main[data-detail-view], main[data-entity-type]');
    if (!mainEl) return null;

    const dynamicKind = mainEl.getAttribute('data-detail-view');
    const dynamicRoot = documentObj.querySelector('#dynamic-detail-root');
    const apiBase = client.apiBase || '';

    if (dynamicKind && dynamicRoot) {
        const search = windowObj && windowObj.location ? windowObj.location.search : '';
        const slug = new URLSearchParams(search).get('slug') || '';

        if (!slug) {
            dynamicRoot.innerHTML = renderMissingState(dynamicKind, '');
            callRefreshAnimations(windowObj);
            return null;
        }

        const item = dynamicKind === 'project'
            ? await client.getProjectBySlug(slug)
            : await client.getEventBySlug(slug);

        if (!item) {
            dynamicRoot.innerHTML = renderMissingState(dynamicKind, slug);
            callRefreshAnimations(windowObj);
            return null;
        }

        documentObj.title = `${item.title} | Emmanuel Urbina`;
        dynamicRoot.innerHTML = dynamicKind === 'project'
            ? renderDynamicProject(item, apiBase)
            : renderDynamicEvent(item, apiBase);

        callRefreshAnimations(windowObj);
        return item;
    }

    // Static detail page: keep rich static HTML intact unless live CMS API is active
    const entityType = mainEl.getAttribute('data-entity-type');
    const entitySlug = mainEl.getAttribute('data-entity-slug');
    if (apiBase && entityType && entitySlug) {
        try {
            const item = entityType === 'project'
                ? await client.getProjectBySlug(entitySlug)
                : entityType === 'event'
                    ? await client.getEventBySlug(entitySlug)
                    : null;
            if (item && !isFallbackResult(item) && item.title) {
                const ledeEl = documentObj.querySelector('.detail-lede');
                if (ledeEl && item.summary) {
                    ledeEl.textContent = item.summary;
                }
            }
        } catch {
            // Keep static HTML on API error
        }
    }

    callRefreshAnimations(windowObj);
    return null;
}

function initDetailBrowser() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    if (!document.querySelector('main[data-detail-view], main[data-entity-type]')) return;

    const run = async () => {
        try {
            const client = createCmsClient({ apiBase: resolveApiBase(window.location, document) });
            await hydrateDetailPage(client, document, window);
        } catch {
            // Keep static fallback content visible
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
        run();
    }
}

initDetailBrowser();
