import { escapeHtml, resolveApiBase, resolveAssetUrl } from './cms-config.js';
import { createCmsClient } from './cms-client.js';

const KNOWN_ART_THEMES = new Set([
    'naskob',
    'elevator',
    'sam',
    'task',
    'data',
    'route',
    'wallpaper',
    'cosmic'
]);

function extractCategoryGroup(categoryTag) {
    const raw = String(categoryTag || '').trim();
    if (!raw) return 'OTROS';
    const [primary] = raw.split('·');
    return primary.trim() || raw;
}

function formatTwoDigits(count) {
    return String(Math.max(0, Number(count) || 0)).padStart(2, '0');
}

function formatPostDate(isoString) {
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
        return isoString.slice(0, 10);
    }
}

export function renderProjectArtMarkup(project, index = 0, apiBase = '', siteRoot = '.') {
    const numLabel = formatTwoDigits(index + 1);
    const theme = KNOWN_ART_THEMES.has(project?.art_theme) ? project.art_theme : 'cosmic';
    const titleEsc = escapeHtml(project?.title || 'Proyecto');
    const categoryEsc = escapeHtml(project?.category_tag || 'SOFTWARE');
    const subtitleEsc = escapeHtml(project?.subtitle || 'ENGINEERING');
    const coverUrl = resolveAssetUrl(project?.cover_image || '', apiBase, siteRoot);

    if (coverUrl) {
        return `<div class="project-art art-${theme}"><span class="art-label">${numLabel} / ${categoryEsc}</span><img class="project-cover-img" src="${escapeHtml(coverUrl)}" alt="${titleEsc}" loading="lazy"><span class="art-footer">${subtitleEsc}</span></div>`;
    }

    switch (theme) {
        case 'naskob': {
            const naskobLogo = resolveAssetUrl('./img/logo-naskob.png', apiBase, siteRoot);
            return `<div class="project-art art-naskob"><span class="art-label">${numLabel} / NASA SPACE APPS 2026 · MENCIÓN HONORÍFICA</span><div class="naskob-orbit"><img src="${escapeHtml(naskobLogo)}" alt="${titleEsc}" loading="lazy"></div><span class="art-footer">NASA POWER + GPM IMERG · MONTE CARLO B=1000</span></div>`;
        }
        case 'elevator':
            return `<div class="project-art art-elevator"><span class="art-label">${numLabel} / ACCESSIBILITY</span><div class="elevator-mark"><span></span><span></span><span></span><i>↑</i></div><span class="art-footer">VISION + VOICE + IOT</span></div>`;
        case 'sam':
            return `<div class="project-art art-sam"><span class="art-label">${numLabel} / CONNECTED SYSTEMS</span><div class="hive-orbit"><i></i><i></i><i></i><b>SAM</b></div><span class="art-footer">SMART APIARY MONITORING</span></div>`;
        case 'task':
            return `<div class="project-art art-task"><span class="art-label">${numLabel} / PERSONAL SYSTEMS</span><div class="task-window"><span></span><span></span><span></span><div><i>✓</i><i></i><i>✓</i></div></div><span class="art-footer">FOCUS, MADE VISIBLE</span></div>`;
        case 'data':
            return `<div class="project-art art-data"><span class="art-label">${numLabel} / DATA STORIES</span><div class="chart-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><span class="art-footer">STATISTICAL INTELLIGENCE</span></div>`;
        case 'route':
            return `<div class="project-art art-route"><span class="art-label">${numLabel} / MOBILITY</span><div class="route-map"><svg viewBox="0 0 300 150" role="presentation"><path d="M12 112 C65 112 45 36 115 55 S170 133 213 84 S249 29 288 36"/><circle cx="12" cy="112" r="6"/><circle cx="288" cy="36" r="6"/></svg></div><span class="art-footer">DISTANCE INTO POSSIBILITY</span></div>`;
        case 'wallpaper':
            return `<div class="project-art art-wallpaper"><span class="art-label">${numLabel} / DESKTOP TOOLS</span><div class="wallpaper-sun"></div><div class="wallpaper-horizon"></div><span class="art-footer">A DIFFERENT VIEW</span></div>`;
        case 'cosmic':
        default:
            return `<div class="project-art art-cosmic"><span class="art-label">${numLabel} / ${categoryEsc}</span><span class="art-footer">${subtitleEsc}</span></div>`;
    }
}

function renderProjectCard(project, index, apiBase) {
    const slug = encodeURIComponent(project.slug || '');
    const href = resolveAssetUrl(
        project.detail_url || `./projects/view.html?slug=${slug}`,
        apiBase,
        '.'
    );
    const stackLabel = Array.isArray(project.stack_tags) && project.stack_tags.length > 0
        ? project.stack_tags.slice(0, 3).join(' · ').toUpperCase()
        : (project.category_tag || 'SOFTWARE');
    const featuredAttr = project.featured ? 'true' : 'false';
    const categoryAttr = escapeHtml(extractCategoryGroup(project.category_tag));
    const featureClass = index === 0 ? ' project-feature' : '';

    return `<a class="project-card${featureClass}" href="${escapeHtml(href)}" data-featured="${featuredAttr}" data-category="${categoryAttr}">
        ${renderProjectArtMarkup(project, index, apiBase, '.')}
        <div class="project-meta"><div><span class="project-type">${escapeHtml(stackLabel)}</span><h3>${escapeHtml(project.title)}</h3></div><span class="project-arrow">↗</span></div>
        <p>${escapeHtml(project.summary)}</p>
    </a>`;
}

function renderFilterBar(projects, activeFilter) {
    const featuredCount = projects.filter(p => p.featured).length || projects.length;
    const categories = [];
    for (const proj of projects) {
        const group = extractCategoryGroup(proj.category_tag);
        if (group && !categories.includes(group)) {
            categories.push(group);
        }
    }

    const pills = [
        { key: 'featured', label: `Destacados (${featuredCount})` },
        { key: 'all', label: `Todos (${projects.length})` },
        ...categories.map(cat => ({ key: cat, label: cat }))
    ];

    const pillsHtml = pills.map(pill => {
        const isActive = pill.key === activeFilter;
        return `<button class="filter-pill${isActive ? ' is-active' : ''}" type="button" data-filter="${escapeHtml(pill.key)}" aria-pressed="${isActive ? 'true' : 'false'}">${escapeHtml(pill.label)}</button>`;
    }).join('');

    return { pillsHtml, categories };
}

function filterProjects(projects, activeFilter) {
    if (activeFilter === 'all') return projects;
    if (activeFilter === 'featured') {
        const featured = projects.filter(p => Boolean(p.featured));
        return featured.length > 0 ? featured : projects;
    }
    return projects.filter(p => extractCategoryGroup(p.category_tag).toLowerCase() === activeFilter.toLowerCase());
}

function renderSkills(skills, apiBase) {
    return skills.map(skill => {
        const iconSrc = resolveAssetUrl(skill.icon_url, apiBase, '.');
        const nameEsc = escapeHtml(skill.name);
        return `<div class="skill-tile"><img src="${escapeHtml(iconSrc)}" alt="${nameEsc}" loading="lazy"><span>${nameEsc}</span><small>${escapeHtml(skill.category_label)}</small></div>`;
    }).join('');
}

function renderEvents(events, apiBase) {
    return events.map(evt => {
        const slug = encodeURIComponent(evt.slug || '');
        const href = resolveAssetUrl(evt.detail_url || `./events/view.html?slug=${slug}`, apiBase, '.');
        const imgUrl = resolveAssetUrl(evt.image_url || '', apiBase, '.');
        const visualHtml = imgUrl
            ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(evt.title)}" loading="lazy">`
            : `<!-- FOTO PERSONALIZADA ${escapeHtml(evt.title).toUpperCase()}: reemplaza .event-cosmic-art por <img src="./img/tu-foto-evento.jpg" alt="${escapeHtml(evt.title)}"> cuando tengas la foto --><div class="event-cosmic-art"><span class="event-cosmic-badge">${escapeHtml(evt.badge || evt.title)}</span></div>`;

        return `<a class="event-panel reveal" href="${escapeHtml(href)}">${visualHtml}<div><span>${escapeHtml(evt.location_year)}</span><h3>${escapeHtml(evt.title)}</h3><p>${escapeHtml(evt.summary)}</p></div><b>↗</b></a>`;
    }).join('');
}

function renderCredentials(credentials, fallbackUrl, apiBase = '') {
    return credentials.map(cred => {
        const targetUrl = resolveAssetUrl(cred.url || fallbackUrl || '', apiBase, '.');
        const titleHtml = targetUrl
            ? `<a href="${escapeHtml(targetUrl)}" target="_blank" rel="noreferrer">${escapeHtml(cred.title)}</a>`
            : escapeHtml(cred.title);
        return `<div><span>${escapeHtml(cred.year)}</span><p>${titleHtml} <small>${escapeHtml(cred.issuer)}</small></p><b>↗</b></div>`;
    }).join('');
}

function renderRecentPosts(posts, apiBase) {
    return posts.map(post => {
        const href = `./blog/post.html?slug=${encodeURIComponent(post.slug || '')}`;
        const coverUrl = resolveAssetUrl(post.cover_image || '', apiBase, '.');
        const coverHtml = coverUrl
            ? `<div class="post-card-cover"><img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(post.title)}" loading="lazy"></div>`
            : '';
        const dateText = formatPostDate(post.published_at || post.created_at);
        const readingMinutes = Number(post.reading_time_min) || 3;

        return `<a class="post-card" href="${escapeHtml(href)}">
            <div>
                ${coverHtml}
                <div class="post-card-meta"><span>${escapeHtml(post.category || 'Ingeniería')}</span><time datetime="${escapeHtml(post.published_at || '')}">${escapeHtml(dateText)}</time></div>
                <h3>${escapeHtml(post.title)}</h3>
                <p>${escapeHtml(post.excerpt || '')}</p>
            </div>
            <div class="post-card-footer"><span class="post-card-reading">${readingMinutes} min de lectura</span><span class="post-card-arrow">↗</span></div>
        </a>`;
    }).join('');
}

function callRefreshAnimations(win) {
    if (win && typeof win.refreshPortfolioAnimations === 'function') {
        win.refreshPortfolioAnimations();
    }
}

/**
 * Declaratively hydrates the landing page sections from cms-api or JSON fallback.
 */
export async function hydrateLanding(client, documentObj = typeof document !== 'undefined' ? document : null) {
    if (!client || !documentObj) return null;

    const win = documentObj.defaultView || (typeof window !== 'undefined' ? window : null);
    const apiBase = client.apiBase || '';
    const portfolio = await client.getPortfolio();
    if (!portfolio) return null;

    const profile = portfolio.profile || {};
    const skills = (Array.isArray(portfolio.skills) ? portfolio.skills : [])
        .filter(item => item && item.visible !== false)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    const projects = (Array.isArray(portfolio.projects) ? portfolio.projects : [])
        .filter(item => item && item.visible !== false)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    const events = (Array.isArray(portfolio.events) ? portfolio.events : [])
        .filter(item => item && item.visible !== false)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    const credentials = (Array.isArray(portfolio.credentials) ? portfolio.credentials : [])
        .filter(item => item && item.visible !== false)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

    let recentPosts = Array.isArray(portfolio.recent_posts) ? portfolio.recent_posts : [];
    if (recentPosts.length === 0 && typeof client.listPosts === 'function') {
        try {
            recentPosts = await client.listPosts({ limit: 3 });
        } catch {
            recentPosts = [];
        }
    }
    recentPosts = recentPosts.slice(0, 3);

    // 1. Hero optional updates
    const heroEyebrow = documentObj.querySelector('#inicio .eyebrow');
    if (heroEyebrow && profile.eyebrow) {
        heroEyebrow.innerHTML = `<span class="status-dot"></span> ${escapeHtml(profile.eyebrow)}`;
    }
    const heroTitle = documentObj.querySelector('#inicio .hero-title');
    if (heroTitle && profile.hero_title) {
        heroTitle.innerHTML = `${escapeHtml(profile.hero_title)}<br><span>${escapeHtml(profile.hero_accent || '')}</span>`;
    }
    const heroLede = documentObj.querySelector('#inicio .hero-lede');
    if (heroLede && profile.hero_lede) {
        heroLede.textContent = profile.hero_lede;
    }

    // 2. Manifesto
    const manifestoKicker = documentObj.querySelector('#manifiesto .manifesto-kicker');
    if (manifestoKicker && profile.manifesto_kicker) {
        manifestoKicker.textContent = profile.manifesto_kicker;
    }
    const manifestoTitle = documentObj.querySelector('#manifiesto .manifesto-title');
    if (manifestoTitle && profile.manifesto_title) {
        manifestoTitle.innerHTML = `${escapeHtml(profile.manifesto_title)}<br><span>${escapeHtml(profile.manifesto_accent || '')}</span>`;
    }
    const manifestoBody = documentObj.querySelector('#manifiesto .manifesto-bottom > p');
    if (manifestoBody && profile.manifesto_body) {
        manifestoBody.textContent = profile.manifesto_body;
    }
    const manifestoStats = documentObj.querySelector('#manifiesto .manifesto-stats');
    if (manifestoStats) {
        manifestoStats.innerHTML = `<div><strong>${formatTwoDigits(skills.length)}</strong><span>TECNOLOGÍAS<br>FAVORITAS</span></div><div><strong>${formatTwoDigits(projects.length)}</strong><span>PROYECTOS<br>PUBLICADOS</span></div>`;
    }

    // 3. Expertise / Skills
    const skillRibbon = documentObj.querySelector('#expertise .skill-ribbon');
    if (skillRibbon && skills.length > 0) {
        skillRibbon.innerHTML = renderSkills(skills, apiBase);
    }

    // 4. Projects + interactive filter bar
    const filterBar = documentObj.querySelector('#trabajo .project-filter-bar');
    const projectGrid = documentObj.querySelector('#trabajo .project-grid');
    const allProjectsToggle = documentObj.querySelector('#trabajo .all-projects');

    let activeFilter = projects.some(p => p.featured) ? 'featured' : 'all';

    const applyProjectFilter = nextFilter => {
        activeFilter = nextFilter || 'all';
        const filtered = filterProjects(projects, activeFilter);

        if (projectGrid) {
            projectGrid.innerHTML = filtered
                .map((proj, idx) => renderProjectCard(proj, idx, apiBase))
                .join('');
        }

        if (filterBar) {
            const { pillsHtml } = renderFilterBar(projects, activeFilter);
            filterBar.innerHTML = `<div class="filter-pills">${pillsHtml}</div><div class="project-filter-meta">Mostrando ${filtered.length} de ${projects.length}</div>`;
        }

        if (allProjectsToggle && typeof allProjectsToggle.setAttribute === 'function') {
            if (activeFilter === 'all') {
                allProjectsToggle.setAttribute('data-filter', 'featured');
                allProjectsToggle.innerHTML = 'Ver solo destacados <span>↑</span>';
            } else {
                allProjectsToggle.setAttribute('data-filter', 'all');
                allProjectsToggle.innerHTML = `Ver todos los proyectos (${projects.length}) <span>↓</span>`;
            }
        }
    };

    if (projects.length > 0) {
        applyProjectFilter(activeFilter);

        if (filterBar && typeof filterBar.addEventListener === 'function' && filterBar.dataset?.filterBound !== 'true') {
            if (filterBar.dataset) filterBar.dataset.filterBound = 'true';
            filterBar.addEventListener('click', event => {
                const target = event && event.target;
                const btn = target && typeof target.closest === 'function'
                    ? target.closest('[data-filter]')
                    : target;
                const chosen = btn && (btn.dataset?.filter || (typeof btn.getAttribute === 'function' && btn.getAttribute('data-filter')));
                if (!chosen) return;
                applyProjectFilter(chosen);
                callRefreshAnimations(win);
            });
        }

        if (allProjectsToggle && typeof allProjectsToggle.addEventListener === 'function' && allProjectsToggle.dataset?.filterBound !== 'true') {
            if (allProjectsToggle.dataset) allProjectsToggle.dataset.filterBound = 'true';
            allProjectsToggle.addEventListener('click', event => {
                if (event && typeof event.preventDefault === 'function') event.preventDefault();
                const next = allProjectsToggle.getAttribute('data-filter') || 'all';
                applyProjectFilter(next);
                callRefreshAnimations(win);
            });
        }
    }

    // 5. Events
    const eventStack = documentObj.querySelector('#trayectoria .event-stack');
    if (eventStack && events.length > 0) {
        eventStack.innerHTML = renderEvents(events, apiBase);
    }

    // 6. Credentials
    const credentialList = documentObj.querySelector('#credenciales .credential-list');
    if (credentialList && credentials.length > 0) {
        credentialList.innerHTML = renderCredentials(credentials, profile.certificates_folder_url, apiBase);
    }
    const driveLink = documentObj.querySelector('#credenciales .credentials-drive-link');
    if (driveLink && profile.certificates_folder_url && typeof driveLink.setAttribute === 'function') {
        driveLink.setAttribute('href', resolveAssetUrl(profile.certificates_folder_url, apiBase, '.'));
    }

    // 7. Recent Dev Blog posts
    const blogGrid = documentObj.querySelector('#blog .blog-grid');
    if (blogGrid && recentPosts.length > 0) {
        blogGrid.innerHTML = renderRecentPosts(recentPosts, apiBase);
    }

    callRefreshAnimations(win);
    return portfolio;
}

function bindStaticProjectFilters() {
    const filterBar = document.querySelector('#trabajo .project-filter-bar');
    const grid = document.querySelector('#trabajo .project-grid');
    const allToggle = document.querySelector('#trabajo .all-projects');
    if (!filterBar || !grid) return;

    const cards = Array.from(grid.querySelectorAll('.project-card'));
    const applyStaticFilter = filter => {
        let shown = 0;
        cards.forEach(card => {
            const isFeatured = card.getAttribute('data-featured') === 'true';
            const cat = (card.getAttribute('data-category') || '').toLowerCase();
            const match = filter === 'all' || (filter === 'featured' ? isFeatured : cat === filter.toLowerCase());
            card.style.display = match ? '' : 'none';
            if (match) shown += 1;
        });
        filterBar.querySelectorAll('[data-filter]').forEach(btn => {
            const active = btn.getAttribute('data-filter') === filter;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        const meta = filterBar.querySelector('.project-filter-meta');
        if (meta) meta.textContent = `Mostrando ${shown} de ${cards.length}`;
        if (allToggle) {
            allToggle.setAttribute('data-filter', filter === 'all' ? 'featured' : 'all');
            allToggle.innerHTML = filter === 'all'
                ? 'Ver solo destacados <span>↑</span>'
                : `Ver todos los proyectos (${cards.length}) <span>↓</span>`;
        }
        callRefreshAnimations(window);
    };

    filterBar.addEventListener('click', event => {
        const btn = event.target?.closest?.('[data-filter]');
        if (btn) applyStaticFilter(btn.getAttribute('data-filter'));
    });
    if (allToggle) {
        allToggle.addEventListener('click', event => {
            event.preventDefault();
            applyStaticFilter(allToggle.getAttribute('data-filter') || 'all');
        });
    }
    applyStaticFilter('featured');
}

function initLandingBrowser() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    if (!document.querySelector('#trabajo .project-grid')) return;

    const run = async () => {
        try {
            const client = createCmsClient({ apiBase: resolveApiBase(window.location, document) });
            await hydrateLanding(client, document);
        } catch {
            // Keep initial semantic HTML visible and keep filters interactive if fetch is blocked (e.g. file://)
            bindStaticProjectFilters();
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
        run();
    }
}

initLandingBrowser();
