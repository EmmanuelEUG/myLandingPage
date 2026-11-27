import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function makeFakeElement(tagName = 'div') {
    const attrs = new Map();
    const classes = new Set();
    const listeners = {};
    const el = {
        tagName: tagName.toUpperCase(),
        style: {},
        dataset: {},
        innerHTML: '',
        textContent: '',
        children: [],
        attributes: attrs,
        classList: {
            add(...names) { names.forEach(n => classes.add(n)); },
            remove(...names) { names.forEach(n => classes.delete(n)); },
            toggle(name, force) {
                if (force === undefined) {
                    if (classes.has(name)) { classes.delete(name); return false; }
                    classes.add(name); return true;
                }
                if (force) classes.add(name); else classes.delete(name);
                return Boolean(force);
            },
            contains(name) { return classes.has(name); }
        },
        get className() {
            return Array.from(classes).join(' ');
        },
        set className(val) {
            classes.clear();
            String(val || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        hasAttribute(k) { return attrs.has(k); },
        addEventListener(type, fn) {
            listeners[type] = listeners[type] || [];
            listeners[type].push(fn);
        },
        dispatchEvent(evt) {
            const list = listeners[evt.type] || [];
            for (const fn of list) fn(evt);
        },
        appendChild(child) {
            el.children.push(child);
            return child;
        },
        querySelector() { return null; },
        querySelectorAll() { return []; }
    };
    return el;
}

test('resolveApiBase resolves production meta/config vs localhost vs static origin', async () => {
    const { resolveApiBase } = await import('../../js/cms-config.js');

    // 1. Meta tag wins in production or local
    const docWithMeta = {
        querySelector(sel) {
            if (sel === 'meta[name="cms-api-base"]') {
                return { getAttribute: (name) => (name === 'content' ? 'https://api.emmanuel.dev/' : null) };
            }
            return null;
        }
    };
    assert.equal(
        resolveApiBase({ hostname: 'emmanuel.dev', protocol: 'https:' }, docWithMeta),
        'https://api.emmanuel.dev'
    );

    // 2. window.__CMS_CONFIG__.apiBase fallback when no meta
    const docWithGlobal = {
        defaultView: { __CMS_CONFIG__: { apiBase: 'https://cms.aws.example.com/' } },
        querySelector: () => null
    };
    assert.equal(
        resolveApiBase({ hostname: 'cdn.example.com', protocol: 'https:' }, docWithGlobal),
        'https://cms.aws.example.com'
    );

    // 3. localhost / 127.0.0.1 defaults to http://localhost:8080
    const emptyDoc = { querySelector: () => null };
    assert.equal(
        resolveApiBase({ hostname: 'localhost', protocol: 'http:' }, emptyDoc),
        'http://localhost:8080'
    );
    assert.equal(
        resolveApiBase({ hostname: '127.0.0.1', protocol: 'http:' }, emptyDoc),
        'http://localhost:8080'
    );

    // 4. Non-configured production static hosting returns empty string (does not probe localhost)
    assert.equal(
        resolveApiBase({ hostname: 'emmanuel.github.io', protocol: 'https:' }, emptyDoc),
        ''
    );
});

test('resolveAssetUrl enforces strict URL allowlist against obfuscated and active schemes', async () => {
    const { resolveAssetUrl } = await import('../../js/cms-config.js');

    // Unsafe / obfuscated schemes must be rejected
    assert.equal(resolveAssetUrl('javascript:alert(1)'), '');
    assert.equal(resolveAssetUrl('java\tscript:alert(1)'), '');
    assert.equal(resolveAssetUrl('  java\u0000script:alert(1) '), '');
    assert.equal(resolveAssetUrl('vbscript:msgbox(1)'), '');
    assert.equal(resolveAssetUrl('data:text/html,<script>alert(1)</script>'), '');
    assert.equal(resolveAssetUrl('data:image/svg+xml,<svg onload=alert(1)>'), '');
    assert.equal(resolveAssetUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
    assert.equal(resolveAssetUrl('data:application/xhtml+xml,<html/>'), '');
    assert.equal(resolveAssetUrl('//evil.example/phish'), '');

    // Allowlisted URLs resolve properly
    assert.equal(resolveAssetUrl('https://github.com/EmmanuelEUG'), 'https://github.com/EmmanuelEUG');
    assert.equal(resolveAssetUrl('http://localhost:8080/media/a.png'), 'http://localhost:8080/media/a.png');
    assert.equal(resolveAssetUrl('./img/logo-kotlin.svg', '', '..'), '../img/logo-kotlin.svg');
    assert.equal(resolveAssetUrl('./img/logo-kotlin.svg', '', '.'), './img/logo-kotlin.svg');
    assert.equal(resolveAssetUrl('/media/cert.png', 'https://api.emmanuel.dev/', '.'), 'https://api.emmanuel.dev/media/cert.png');
    assert.equal(resolveAssetUrl('/media/cert.png', '', '..'), '../media/cert.png');
    assert.equal(resolveAssetUrl('#contacto'), '#contacto');
    assert.equal(resolveAssetUrl('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
});

test('createCmsClient fetches API when healthy and falls back to data/*.json on error or timeout', async () => {
    const { createCmsClient } = await import('../../js/cms-client.js');

    const snapshotPortfolio = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/portfolio.json'), 'utf8'));
    const snapshotPosts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/blog-posts.json'), 'utf8'));

    // Happy path against API
    const calls = [];
    const okClient = createCmsClient({
        apiBase: 'http://localhost:8080',
        fallbackBase: '.',
        timeoutMs: 200,
        fetchImpl: async (url) => {
            calls.push(url);
            if (url.endsWith('/api/v1/portfolio')) {
                return { ok: true, status: 200, json: async () => snapshotPortfolio };
            }
            if (url.includes('/api/v1/posts?')) {
                return { ok: true, status: 200, json: async () => ({ items: snapshotPosts, total: snapshotPosts.length }) };
            }
            return { ok: false, status: 404, json: async () => ({}) };
        }
    });

    const livePortfolio = await okClient.getPortfolio();
    assert.equal(livePortfolio.skills.length, 7);
    assert.equal(calls[0], 'http://localhost:8080/api/v1/portfolio');

    // Network error fallback
    const errorClient = createCmsClient({
        apiBase: 'http://localhost:8080',
        fallbackBase: '.',
        timeoutMs: 150,
        fetchImpl: async (url) => {
            if (url.startsWith('http://localhost:8080')) {
                throw new Error('ECONNREFUSED');
            }
            if (url.endsWith('/data/portfolio.json')) {
                return { ok: true, status: 200, json: async () => snapshotPortfolio };
            }
            if (url.endsWith('/data/blog-posts.json')) {
                return { ok: true, status: 200, json: async () => snapshotPosts };
            }
            return { ok: false, status: 404, json: async () => ({}) };
        }
    });

    const fallbackPortfolio = await errorClient.getPortfolio();
    assert.equal(fallbackPortfolio.projects.length, 12);
    assert.equal(fallbackPortfolio.credentials.length, 8);

    const naskob = await errorClient.getProjectBySlug('naskob');
    assert.equal(naskob.slug, 'naskob');
    assert.equal(naskob.art_theme, 'naskob');

    const nasaEvent = await errorClient.getEventBySlug('nasa-space-apps-2026');
    assert.equal(nasaEvent.slug, 'nasa-space-apps-2026');

    const posts = await errorClient.listPosts({ category: 'Arquitectura' });
    assert.ok(posts.length >= 1);

    // Timeout fallback (API hangs past timeoutMs)
    const timeoutClient = createCmsClient({
        apiBase: 'http://localhost:8080',
        fallbackBase: '.',
        timeoutMs: 25,
        fetchImpl: (url, opts = {}) => {
            if (url.startsWith('http://localhost:8080')) {
                return new Promise((_resolve, reject) => {
                    if (opts.signal) {
                        opts.signal.addEventListener('abort', () => reject(new Error('AbortError')));
                    }
                });
            }
            if (url.endsWith('/data/portfolio.json')) {
                return Promise.resolve({ ok: true, status: 200, json: async () => snapshotPortfolio });
            }
            return Promise.resolve({ ok: true, status: 200, json: async () => snapshotPosts });
        }
    });

    const timedOutPortfolio = await timeoutClient.getPortfolio();
    assert.equal(timedOutPortfolio.skills.length, 7);
});

test('hydrateLanding preserves art_theme, supports 12-project filter toggle, renders NASA cosmic art, and refreshes animations', async () => {
    const { hydrateLanding } = await import('../../js/landing-hydrate.js');
    const snapshotPortfolio = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/portfolio.json'), 'utf8'));
    const snapshotPosts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/blog-posts.json'), 'utf8'));

    let refreshCount = 0;
    const windowObj = {
        refreshPortfolioAnimations() {
            refreshCount += 1;
        }
    };

    const nodes = {
        '#manifiesto .manifesto-kicker': makeFakeElement('p'),
        '#manifiesto .manifesto-title': makeFakeElement('h2'),
        '#manifiesto .manifesto-bottom > p': makeFakeElement('p'),
        '#manifiesto .manifesto-stats': makeFakeElement('div'),
        '#expertise .skill-ribbon': makeFakeElement('div'),
        '#trabajo .project-filter-bar': makeFakeElement('div'),
        '#trabajo .project-grid': makeFakeElement('div'),
        '#trayectoria .event-stack': makeFakeElement('div'),
        '#credenciales .credential-list': makeFakeElement('div'),
        '#credenciales .credentials-drive-link': makeFakeElement('a'),
        '#blog .blog-grid': makeFakeElement('div')
    };

    const filterClicks = [];
    nodes['#trabajo .project-filter-bar'].addEventListener = (type, fn) => {
        if (type === 'click') filterClicks.push(fn);
    };

    const documentObj = {
        defaultView: windowObj,
        querySelector(sel) {
            return nodes[sel] || null;
        },
        querySelectorAll() {
            return [];
        }
    };

    const fakeClient = {
        apiBase: '',
        async getPortfolio() {
            return { ...snapshotPortfolio, recent_posts: snapshotPosts.slice(0, 3) };
        }
    };

    await hydrateLanding(fakeClient, documentObj);

    // Manifesto stats reflect 07 skills and 12 projects
    assert.match(nodes['#manifiesto .manifesto-stats'].innerHTML, /07/);
    assert.match(nodes['#manifiesto .manifesto-stats'].innerHTML, /12/);

    // Skills contain Kotlin + svg icon
    assert.match(nodes['#expertise .skill-ribbon'].innerHTML, /Kotlin/);
    assert.match(nodes['#expertise .skill-ribbon'].innerHTML, /logo-kotlin\.svg/);

    // Projects preserve art_theme classes (naskob, elevator, sam, task, data, route, wallpaper)
    const initialProjectsHtml = nodes['#trabajo .project-grid'].innerHTML;
    assert.match(initialProjectsHtml, /art-naskob/);
    assert.match(initialProjectsHtml, /naskob-orbit/);
    assert.match(initialProjectsHtml, /art-elevator/);

    // Filter bar includes "Todos (12)" and category buttons
    const filterHtml = nodes['#trabajo .project-filter-bar'].innerHTML;
    assert.match(filterHtml, /data-filter="all"/);
    assert.match(filterHtml, /12/);

    // Clicking "all" renders all 12 projects including cosmic ones and triggers refreshPortfolioAnimations
    assert.ok(filterClicks.length > 0, 'Expected click listener on .project-filter-bar');
    const allButtonMock = {
        dataset: { filter: 'all' },
        getAttribute(name) { return name === 'data-filter' ? 'all' : null; },
        closest(sel) { return sel === '[data-filter]' ? allButtonMock : null; }
    };
    filterClicks[0]({ target: allButtonMock });

    const allProjectsHtml = nodes['#trabajo .project-grid'].innerHTML;
    assert.match(allProjectsHtml, /VarroaDoseCalc/);
    assert.match(allProjectsHtml, /art-cosmic/);
    assert.ok(refreshCount >= 2, `Expected refreshPortfolioAnimations called at least twice, got ${refreshCount}`);

    // Events include NASA cosmic art and original photos
    const eventsHtml = nodes['#trayectoria .event-stack'].innerHTML;
    assert.match(eventsHtml, /event-cosmic-art/);
    assert.match(eventsHtml, /event-cosmic-badge/);
    assert.match(eventsHtml, /congresoaniei\.jpeg/);
    assert.match(eventsHtml, /kiskitFallFest\.png/);

    // Credentials include all 8 real items and Google Drive link
    const credsHtml = nodes['#credenciales .credential-list'].innerHTML;
    assert.match(credsHtml, /Operating Systems Support/);
    assert.match(credsHtml, /Introduction to Computer Vision with TensorFlow/);
    assert.equal(
        nodes['#credenciales .credentials-drive-link'].getAttribute('href'),
        'https://drive.google.com/drive/folders/15ldiQJsAP71DhlpqLGA1FNK6AiKXH-TG?usp=sharing'
    );

    // Blog section renders 3 recent posts
    const blogHtml = nodes['#blog .blog-grid'].innerHTML;
    assert.match(blogHtml, /post-card/);
    assert.match(blogHtml, /arquitectura-naskob-nasa-space-apps/);

    // Credential pointing to CMS-hosted /media/... resolves against apiBase
    const apiClient = {
        apiBase: 'https://api.emmanuel.dev',
        async getPortfolio() {
            return {
                ...snapshotPortfolio,
                credentials: [
                    {
                        id: 'cred-media',
                        year: '2026',
                        title: 'Certificado CMS Media',
                        issuer: 'AWS',
                        url: '/media/cert-aws.pdf',
                        sort_order: 1,
                        visible: true
                    }
                ],
                recent_posts: snapshotPosts.slice(0, 3)
            };
        }
    };
    await hydrateLanding(apiClient, documentObj);
    assert.match(
        nodes['#credenciales .credential-list'].innerHTML,
        /href="https:\/\/api\.emmanuel\.dev\/media\/cert-aws\.pdf"/
    );
});

test('detail-page.js renders dynamic project/event views safely and calls refreshPortfolioAnimations', async () => {
    const { hydrateDetailPage } = await import('../../js/detail-page.js');
    const snapshotPortfolio = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/portfolio.json'), 'utf8'));

    let refreshed = 0;
    const rootEl = makeFakeElement('div');
    const mainEl = makeFakeElement('main');
    mainEl.setAttribute('data-detail-view', 'project');

    const doc = {
        title: '',
        querySelector(sel) {
            if (sel === 'main[data-detail-view], main[data-entity-type]') return mainEl;
            if (sel === '#dynamic-detail-root') return rootEl;
            return null;
        }
    };
    const win = {
        location: { search: '?slug=naskob', pathname: '/projects/view.html' },
        refreshPortfolioAnimations() { refreshed += 1; }
    };
    const client = {
        apiBase: '',
        async getProjectBySlug(slug) {
            return snapshotPortfolio.projects.find(p => p.slug === slug) || null;
        }
    };

    await hydrateDetailPage(client, doc, win);
    assert.match(rootEl.innerHTML, /NasKob/);
    assert.match(rootEl.innerHTML, /naskob-frontend/);
    assert.match(rootEl.innerHTML, /naskov-api/);
    assert.ok(refreshed >= 1);
});

test('telemetry.js sends pageview and dwell silently without throwing when network fails', async () => {
    const { trackPageTelemetry } = await import('../../js/telemetry.js');

    const sentRaw = [];
    const docListeners = {};
    const winListeners = {};

    const docObj = {
        visibilityState: 'visible',
        referrer: 'https://google.com',
        querySelector(sel) {
            if (sel === 'main[data-entity-type]') {
                return {
                    getAttribute(name) {
                        if (name === 'data-entity-type') return 'project';
                        if (name === 'data-entity-slug') return 'naskob';
                        return null;
                    }
                };
            }
            return null;
        },
        addEventListener(type, fn) {
            docListeners[type] = docListeners[type] || [];
            docListeners[type].push(fn);
        }
    };

    const store = new Map();
    const winObj = {
        location: { pathname: '/projects/naskob.html', search: '' },
        navigator: {
            sendBeacon(_url, body) {
                sentRaw.push(body);
                throw new Error('sendBeacon blocked');
            }
        },
        sessionStorage: {
            getItem: k => store.get(k) ?? null,
            setItem: (k, v) => store.set(k, String(v))
        },
        fetch() {
            return Promise.reject(new Error('Network down'));
        },
        addEventListener(type, fn) {
            winListeners[type] = winListeners[type] || [];
            winListeners[type].push(fn);
        }
    };

    // Must never throw even if sendBeacon throws and fetch rejects
    assert.doesNotThrow(() => {
        trackPageTelemetry('http://localhost:8080', docObj, winObj);
    });
    assert.equal(sentRaw.length, 1);
    const firstPayload = JSON.parse(typeof sentRaw[0] === 'string' ? sentRaw[0] : await sentRaw[0].text());
    assert.equal(firstPayload.event_type, 'pageview');
    assert.equal(firstPayload.content_type, 'project');
    assert.equal(firstPayload.content_slug, 'naskob');
    assert.equal(firstPayload.page_path, '/projects/naskob.html');
    assert.ok(firstPayload.session_id);

    // Trigger pagehide dwell event safely
    assert.doesNotThrow(() => {
        for (const fn of winListeners.pagehide || []) fn();
    });
    assert.equal(sentRaw.length, 2);
    const secondPayload = JSON.parse(typeof sentRaw[1] === 'string' ? sentRaw[1] : await sentRaw[1].text());
    assert.equal(secondPayload.event_type, 'dwell');

    // Empty apiBase should also be a silent no-op
    assert.doesNotThrow(() => trackPageTelemetry('', docObj, winObj));
});

test('index.html, subviews js/*.js references, and data/*.json snapshots are complete and consistent', () => {
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

    // No broken ../ paths in index.html
    assert.equal(indexHtml.includes('../'), false, 'index.html must not contain ../ paths');

    // Topbar & mobile nav include Blog
    assert.match(indexHtml, /href="\.\/blog\/index\.html"/);
    assert.match(indexHtml, /class="[^"]*\btopbar-menu-btn\b/);
    assert.match(indexHtml, /class="[^"]*\bmobile-nav\b/);

    // Manifesto stats 07 / 12, Kotlin, NasKob, 12 projects filter, NASA Space Apps 2026, 8 credentials, Google Drive, Dev Blog #blog, side-index 07
    assert.match(indexHtml, /<strong>07<\/strong>/);
    assert.match(indexHtml, /<strong>12<\/strong>/);
    assert.match(indexHtml, /img\/logo-kotlin\.svg/);
    assert.match(indexHtml, /projects\/naskob\.html/);
    assert.match(indexHtml, /project-filter-bar/);
    assert.match(indexHtml, /events\/nasa-space-apps-2026\.html/);
    assert.match(indexHtml, /event-cosmic-art/);
    assert.match(indexHtml, /<!--\s*FOTO PERSONALIZADA NASA SPACE APPS:/);
    assert.match(indexHtml, /https:\/\/drive\.google\.com\/drive\/folders\/15ldiQJsAP71DhlpqLGA1FNK6AiKXH-TG\?usp=sharing/);
    assert.match(indexHtml, /id="blog"/);
    assert.match(indexHtml, /<span>07<\/span>/);

    // Verify all js/*.js files referenced across index.html, projects/*.html, and events/*.html exist on disk
    const htmlTargets = [
        'index.html',
        ...fs.readdirSync(path.join(ROOT, 'projects')).filter(f => f.endsWith('.html')).map(f => path.join('projects', f)),
        ...fs.readdirSync(path.join(ROOT, 'events')).filter(f => f.endsWith('.html')).map(f => path.join('events', f))
    ];

    const deferredTargets = new Set(['./blog/index.html', '../blog/index.html', './blog/post.html', '../blog/post.html']);
    for (const relHtml of htmlTargets) {
        const fullHtmlPath = path.join(ROOT, relHtml);
        const content = fs.readFileSync(fullHtmlPath, 'utf8')
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, '');

        for (const match of content.matchAll(/\b(?:src|href)="([^"]+)"/gi)) {
            const target = match[1];
            if (
                !target ||
                target.startsWith('http://') ||
                target.startsWith('https://') ||
                target.startsWith('mailto:') ||
                target.startsWith('#')
            ) {
                continue;
            }
            const clean = target.split('#')[0].split('?')[0];
            if (!clean || deferredTargets.has(clean)) continue;
            const resolved = path.resolve(path.dirname(fullHtmlPath), clean);
            assert.equal(fs.existsSync(resolved), true, `${relHtml}: broken local reference "${target}"`);
        }
    }

    // Validate canonical data/portfolio.json & data/blog-posts.json schemas
    const portfolio = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/portfolio.json'), 'utf8'));
    assert.ok(portfolio.profile && portfolio.profile.certificates_folder_url);
    assert.equal(portfolio.skills.length, 7);
    assert.equal(portfolio.projects.length, 12);
    assert.equal(portfolio.events.length, 3);
    assert.equal(portfolio.credentials.length, 8);
    for (const proj of portfolio.projects) {
        assert.ok(['naskob', 'elevator', 'sam', 'task', 'data', 'route', 'wallpaper', 'cosmic'].includes(proj.art_theme));
        assert.ok(Array.isArray(proj.repo_links));
    }

    const posts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/blog-posts.json'), 'utf8'));
    assert.equal(posts.length, 3);
    for (const post of posts) {
        assert.equal(post.status, 'published');
        assert.ok(post.content_markdown && post.content_markdown.length > 50);
        assert.ok(Array.isArray(post.blocks) && post.blocks.length >= 3);
    }
});
