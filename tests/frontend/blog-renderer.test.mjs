import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const {
    renderPostContent,
    filterPosts,
    sanitizeHtml
} = await import('../../js/blog-renderer.js');

const {
    hydrateBlogIndexPage,
    hydrateBlogPostPage,
    parseMarkdownDocument
} = await import('../../js/blog-page.js');

test('renderPostContent renders all structured CMS block types and extracts TOC', () => {
    const post = {
        title: 'Prueba de bloques',
        blocks: [
            { type: 'h2', text: 'Arquitectura Inicial' },
            { type: 'paragraph', text: 'Texto con **negritas**, *cursiva* y `código`.' },
            { type: 'h3', text: 'Subsección de Puertos' },
            { type: 'list', ordered: false, items: ['Primer punto', 'Segundo punto'] },
            { type: 'list', ordered: true, items: ['Paso uno', 'Paso dos'] },
            {
                type: 'code',
                language: 'python',
                filename: 'domain/model.py',
                code: 'def calculate(x: int) -> int:\n    return x * 2'
            },
            {
                type: 'callout',
                tone: 'violet',
                title: 'Nota clave',
                text: 'El dominio no importa frameworks.'
            },
            {
                type: 'callout',
                tone: 'pink',
                title: 'Alerta',
                text: 'Validación estricta en borde.'
            },
            {
                type: 'quote',
                text: 'Simplicidad es confiabilidad.',
                author: 'Edsger Dijkstra'
            },
            {
                type: 'image',
                url: './img/logo-naskob.png',
                alt: 'Diagrama NasKob',
                caption: 'Arquitectura orbital'
            },
            { type: 'divider' },
            { type: 'h2', text: 'Arquitectura Inicial' }
        ]
    };

    const { html, toc } = renderPostContent(post, { siteRoot: '..' });

    assert.equal(toc.length, 3);
    assert.deepEqual(toc[0], { id: 'arquitectura-inicial', text: 'Arquitectura Inicial', level: 2 });
    assert.deepEqual(toc[1], { id: 'subseccion-de-puertos', text: 'Subsección de Puertos', level: 3 });
    assert.equal(toc[2].level, 2);
    assert.notEqual(toc[2].id, toc[0].id, 'Duplicate heading titles should receive unique IDs');

    assert.match(html, /<section class="detail-section">/);
    assert.match(html, /<h2 id="arquitectura-inicial">Arquitectura Inicial<\/h2>/);
    assert.match(html, /<h3 id="subseccion-de-puertos">Subsección de Puertos<\/h3>/);
    assert.match(html, /<strong>negritas<\/strong>/);
    assert.match(html, /<em>cursiva<\/em>/);
    assert.match(html, /<code>código<\/code>/);
    assert.match(html, /<ul>[\s\S]*<li>Primer punto<\/li>[\s\S]*<\/ul>/);
    assert.match(html, /<ol>[\s\S]*<li>Paso uno<\/li>[\s\S]*<\/ol>/);
    assert.match(html, /class="code-frame"/);
    assert.match(html, /class="code-frame-header"[\s\S]*python[\s\S]*domain\/model\.py/i);
    assert.match(html, /class="callout-box" data-tone="violet"/);
    assert.match(html, /class="callout-box" data-tone="pink"/);
    assert.match(html, /<blockquote>[\s\S]*Simplicidad es confiabilidad\.[\s\S]*Edsger Dijkstra[\s\S]*<\/blockquote>/);
    assert.match(html, /<img[^>]+src="\.\.\/img\/logo-naskob\.png"[^>]+alt="Diagrama NasKob"/);
    assert.match(html, /<figcaption>Arquitectura orbital<\/figcaption>/);
    assert.match(html, /<hr\b/);
});

test('renderPostContent renders Markdown with frontmatter, fenced code blocks, inline formatting, and TOC', () => {
    const mdPost = {
        content_markdown: [
            '---',
            'title: Hexagonal FastAPI',
            'category: Backend',
            '---',
            '',
            '## Capas del sistema',
            '',
            'Usamos **Puertos** y *Adaptadores* con [FastAPI](https://fastapi.tiangolo.com) y `Protocol`.',
            '',
            '### Contrato de repositorio',
            '',
            '```python title="ports.py"',
            'class PostRepo(Protocol):',
            '    def get(self, slug: str) -> dict | None: ...',
            '```',
            '',
            '- Independencia de ORM',
            '- Pruebas en memoria',
            '',
            '> Aísla primero el dominio.',
            '',
            '---',
            '',
            '![Logo](../img/logo-kotlin.svg)'
        ].join('\n')
    };

    const { html, toc } = renderPostContent(mdPost, { siteRoot: '..' });

    assert.equal(html.includes('category: Backend'), false, 'Frontmatter should be stripped');
    assert.deepEqual(toc, [
        { id: 'capas-del-sistema', text: 'Capas del sistema', level: 2 },
        { id: 'contrato-de-repositorio', text: 'Contrato de repositorio', level: 3 }
    ]);
    assert.match(html, /<h2 id="capas-del-sistema">Capas del sistema<\/h2>/);
    assert.match(html, /<h3 id="contrato-de-repositorio">Contrato de repositorio<\/h3>/);
    assert.match(html, /<strong>Puertos<\/strong>/);
    assert.match(html, /<em>Adaptadores<\/em>/);
    assert.match(html, /<a href="https:\/\/fastapi\.tiangolo\.com"[^>]*>FastAPI<\/a>/);
    assert.match(html, /<code>Protocol<\/code>/);
    assert.match(html, /class="code-frame"[\s\S]*ports\.py[\s\S]*PostRepo/);
    assert.match(html, /<ul>[\s\S]*<li>Independencia de ORM<\/li>[\s\S]*<\/ul>/);
    assert.match(html, /<blockquote>[\s\S]*Aísla primero el dominio\.[\s\S]*<\/blockquote>/);
    assert.match(html, /<hr\b/);
    assert.match(html, /<img[^>]+src="\.\.\/img\/logo-kotlin\.svg"/);
});

test('filterPosts filters by query, category, and tag while excluding drafts', () => {
    const posts = [
        {
            slug: 'naskob-post',
            title: 'Cómo diseñamos NasKob',
            excerpt: 'Simulación Monte Carlo con NASA POWER',
            category: 'Arquitectura',
            tags: ['NASA Space Apps', 'FastAPI'],
            status: 'published',
            published_at: '2026-10-18T14:00:00Z'
        },
        {
            slug: 'fastapi-hex',
            title: 'Arquitectura Hexagonal en FastAPI',
            excerpt: 'Puertos y adaptadores en Python',
            category: 'Backend',
            tags: ['FastAPI', 'Python'],
            status: 'published',
            published_at: '2026-11-04T16:30:00Z'
        },
        {
            slug: 'draft-post',
            title: 'Borrador secreto',
            excerpt: 'No debe mostrarse',
            category: 'Backend',
            tags: ['FastAPI'],
            status: 'draft',
            published_at: '2026-11-20T00:00:00Z'
        }
    ];

    assert.equal(filterPosts(posts, {}).length, 2);
    assert.deepEqual(
        filterPosts(posts, { category: 'backend' }).map(p => p.slug),
        ['fastapi-hex']
    );
    assert.deepEqual(
        filterPosts(posts, { tag: 'nasa space apps' }).map(p => p.slug),
        ['naskob-post']
    );
    assert.deepEqual(
        filterPosts(posts, { query: 'monte carlo' }).map(p => p.slug),
        ['naskob-post']
    );
    assert.deepEqual(
        filterPosts(posts, { query: 'disenamos' }).map(p => p.slug),
        ['naskob-post'],
        'Accent-insensitive query should match'
    );
    assert.deepEqual(
        filterPosts(posts, { category: 'Backend', tag: 'FastAPI', query: 'hexagonal' }).map(p => p.slug),
        ['fastapi-hex']
    );
});

test('sanitizeHtml and renderPostContent neutralize XSS vectors strictly', () => {
    const dirtyHtml = [
        '<p>Texto seguro</p>',
        '<script>alert("xss")</script>',
        '<img src="x" onerror="alert(1)">',
        '<iframe src="https://evil.example"></iframe>',
        '<svg onload=alert(1)><circle r="10"/></svg>',
        '<a href="javascript:alert(1)">malo</a>',
        '<a href="java&#x09;script:alert(1)">ofuscado</a>',
        '<a href="data:text/html,<script>alert(1)</script>">data-html</a>'
    ].join('');

    const cleaned = sanitizeHtml(dirtyHtml);
    assert.match(cleaned, /Texto seguro/);
    assert.equal(/<script/i.test(cleaned), false);
    assert.equal(/<iframe/i.test(cleaned), false);
    assert.equal(/<svg/i.test(cleaned), false);
    assert.equal(/on(?:error|load|click)\s*=/i.test(cleaned), false);
    assert.equal(/javascript:/i.test(cleaned), false);
    assert.equal(/data:text\/html/i.test(cleaned), false);

    const xssMarkdownPost = {
        content_markdown: [
            '## Sección limpia',
            '',
            'Hola <script>alert(1)</script> <img src=x onerror=alert(1)>',
            '',
            '[Click malicioso](javascript:alert(1))',
            '[Ofuscado](java\tscript:alert(1))',
            '![BadImg](data:image/svg+xml;base64,PHN2Zz4=)'
        ].join('\n')
    };

    const renderedMd = renderPostContent(xssMarkdownPost);
    assert.equal(/<script/i.test(renderedMd.html), false);
    assert.equal(/onerror\s*=/i.test(renderedMd.html), false);
    assert.equal(/javascript:/i.test(renderedMd.html), false);
    assert.equal(/data:image\/svg\+xml/i.test(renderedMd.html), false);
    assert.match(renderedMd.html, /Click malicioso/);

    const xssBlocksPost = {
        blocks: [
            { type: 'paragraph', text: '<img src=x onerror=alert(1)> Texto <script>evil()</script>' },
            { type: 'image', url: 'javascript:alert(1)', alt: 'evil' },
            { type: 'code', language: 'html', code: '<script>safeInCodeBlock()</script>' }
        ]
    };

    const renderedBlocks = renderPostContent(xssBlocksPost);
    assert.equal(/<script>evil/i.test(renderedBlocks.html), false);
    assert.equal(/onerror\s*=/i.test(renderedBlocks.html), false);
    assert.equal(/javascript:/i.test(renderedBlocks.html), false);
    assert.match(renderedBlocks.html, /&lt;script&gt;safeInCodeBlock\(\)&lt;\/script&gt;/);
});

test('blog HTML views and seeded markdown posts exist with cosmic shell and valid local links', () => {
    const blogIndexPath = path.join(ROOT, 'blog/index.html');
    const blogPostPath = path.join(ROOT, 'blog/post.html');
    assert.equal(fs.existsSync(blogIndexPath), true, 'Expected blog/index.html to exist');
    assert.equal(fs.existsSync(blogPostPath), true, 'Expected blog/post.html to exist');

    for (const filePath of [blogIndexPath, blogPostPath]) {
        const html = fs.readFileSync(filePath, 'utf8');
        const label = path.relative(ROOT, filePath);

        assert.match(html, /<canvas\b[^>]*class="[^"]*\buniverse\b[^"]*"/i, `${label}: missing .universe`);
        assert.match(html, /<div\b[^>]*class="[^"]*\bgrain\b[^"]*"/i, `${label}: missing .grain`);
        assert.match(html, /<div\b[^>]*class="[^"]*\bcursor-glow\b[^"]*"/i, `${label}: missing .cursor-glow`);
        assert.match(html, /<header\b[^>]*class="[^"]*\btopbar\b[^"]*"/i, `${label}: missing .topbar`);
        assert.match(html, /<nav\b[^>]*class="[^"]*\bmobile-nav\b[^"]*"/i, `${label}: missing .mobile-nav`);
        assert.match(html, /<footer\b[^>]*class="[^"]*\bfooter\b[^"]*"/i, `${label}: missing .footer`);
        assert.match(html, /<div\b[^>]*class="[^"]*\bscroll-progress\b[^"]*"/i, `${label}: missing .scroll-progress`);
        assert.match(html, /href="\.\.\/style\.css"/, `${label}: missing ../style.css`);
        assert.match(html, /src="\.\.\/script\.js"/, `${label}: missing ../script.js`);
        assert.match(html, /src="\.\.\/js\/blog-page\.js"/, `${label}: missing ../js/blog-page.js`);
        assert.match(html, /src="\.\.\/js\/telemetry\.js"/, `${label}: missing ../js/telemetry.js`);

        const cleanHtml = html
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, '');
        for (const match of cleanHtml.matchAll(/\b(?:src|href)="([^"]+)"/gi)) {
            const target = match[1];
            if (!target || /^(?:https?:|mailto:|#)/i.test(target)) continue;
            const cleanTarget = target.split('#')[0].split('?')[0];
            if (!cleanTarget) continue;
            const resolved = path.resolve(path.dirname(filePath), cleanTarget);
            assert.equal(fs.existsSync(resolved), true, `${label}: broken local reference "${target}"`);
        }
    }

    const postHtml = fs.readFileSync(blogPostPath, 'utf8');
    assert.match(postHtml, /class="[^"]*\breading-progress\b[^"]*"/, 'blog/post.html must include .reading-progress');
    assert.match(postHtml, /data-entity-type="blog"/, 'blog/post.html must declare data-entity-type="blog"');

    const expectedPosts = [
        'arquitectura-naskob-nasa-space-apps.md',
        'arquitectura-hexagonal-fastapi.md',
        'kotlin-compose-offline-first.md'
    ];
    for (const mdFile of expectedPosts) {
        const mdPath = path.join(ROOT, 'blog/posts', mdFile);
        assert.equal(fs.existsSync(mdPath), true, `Expected blog/posts/${mdFile} to exist`);
        const mdContent = fs.readFileSync(mdPath, 'utf8');
        assert.match(mdContent, /^---\r?\n[\s\S]+?\r?\n---/, `Expected YAML frontmatter in ${mdFile}`);
        assert.match(mdContent, /^##\s+/m, `Expected markdown headings in ${mdFile}`);
    }
});

test('blog-page.js hydrates index filters/search and post TOC/SEO metadata safely', async () => {
    const samplePosts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/blog-posts.json'), 'utf8'));
    const makeNode = () => {
        const attrs = new Map();
        const listeners = {};
        return {
            innerHTML: '',
            textContent: '',
            value: '',
            setAttribute(k, v) { attrs.set(k, String(v)); },
            getAttribute(k) { return attrs.get(k) ?? null; },
            addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
            trigger(type, ev = {}) { (listeners[type] || []).forEach(fn => fn(ev)); },
            classList: { toggle() {} }
        };
    };

    // 1. Test blog index hydration + search filtering
    const indexNodes = {
        '#blog-grid': makeNode(),
        '.filter-pills': makeNode(),
        '.blog-search-input': makeNode(),
        '.blog-count': makeNode()
    };
    let refreshCount = 0;
    const indexDoc = {
        title: 'Dev Blog',
        querySelector: sel => indexNodes[sel] || null,
        querySelectorAll: () => []
    };
    const indexWin = {
        location: { search: '' },
        refreshPortfolioAnimations() { refreshCount += 1; }
    };
    const fakeClient = {
        apiBase: '',
        async listPosts() { return samplePosts; },
        async getPostBySlug(slug) { return samplePosts.find(p => p.slug === slug) || null; }
    };

    await hydrateBlogIndexPage(fakeClient, indexDoc, indexWin);
    assert.match(indexNodes['#blog-grid'].innerHTML, /arquitectura-naskob-nasa-space-apps/);
    assert.match(indexNodes['.filter-pills'].innerHTML, /data-category="Backend"/);
    assert.equal(indexNodes['.blog-count'].textContent, '3 artículos');
    assert.equal(refreshCount, 1);

    // Search filter narrows down results
    indexNodes['.blog-search-input'].value = 'Kotlin';
    indexNodes['.blog-search-input'].trigger('input');
    assert.equal(indexNodes['.blog-count'].textContent, '1 artículo');
    assert.match(indexNodes['#blog-grid'].innerHTML, /kotlin-compose-offline-first/);
    assert.equal(refreshCount, 2);

    // 2. Test blog post hydration (with TOC and SEO metadata)
    const postNodes = {
        '#blog-post-root': makeNode(),
        'main[data-blog-view="post"]': makeNode(),
        'meta[name="description"]': makeNode()
    };
    const postDoc = {
        title: 'Loading',
        querySelector: sel => postNodes[sel] || null,
        querySelectorAll: () => [],
        getElementById: () => null
    };
    const postWin = {
        location: { search: '?slug=arquitectura-hexagonal-fastapi' },
        refreshPortfolioAnimations() { refreshCount += 1; }
    };

    await hydrateBlogPostPage(fakeClient, postDoc, postWin);
    assert.equal(postNodes['main[data-blog-view="post"]'].getAttribute('data-entity-slug'), 'arquitectura-hexagonal-fastapi');
    assert.match(postDoc.title, /Arquitectura Hexagonal en FastAPI/);
    assert.match(postNodes['meta[name="description"]'].getAttribute('content'), /Puertos y Adaptadores/);
    assert.match(postNodes['#blog-post-root'].innerHTML, /class="toc-rail"/);
    assert.equal(refreshCount, 3);

    // 3. Test show_toc: false disables TOC rail and applies .detail-grid.is-single
    const noTocClient = {
        apiBase: '',
        async getPostBySlug() {
            return { ...samplePosts[1], show_toc: false };
        }
    };
    await hydrateBlogPostPage(noTocClient, postDoc, postWin);
    assert.match(postNodes['#blog-post-root'].innerHTML, /class="detail-grid is-single"/);
    assert.equal(postNodes['#blog-post-root'].innerHTML.includes('class="toc-rail"'), false);

    // 4. Test parseMarkdownDocument frontmatter parser
    const parsed = parseMarkdownDocument(
        fs.readFileSync(path.join(ROOT, 'blog/posts/arquitectura-naskob-nasa-space-apps.md'), 'utf8'),
        'arquitectura-naskob-nasa-space-apps'
    );
    assert.equal(parsed.category, 'Arquitectura');
    assert.ok(parsed.tags.includes('Monte Carlo'));
    assert.match(parsed.content_markdown, /## El problema en campo/);
});

test('sanitizeHtml handles out-of-range numeric HTML entities without throwing RangeError', () => {
    assert.doesNotThrow(() => {
        const decOut = sanitizeHtml('<a href="&#9999999;">x</a><img src="&#999999999999999999999999;">');
        assert.match(decOut, /<a>x<\/a>/);
        assert.equal(/RangeError/i.test(decOut), false);

        const hexOut = sanitizeHtml('<a href="&#x110000;">y</a><a href="&#xFFFFFFFF;">z</a>');
        assert.match(hexOut, /<a>y<\/a>/);
        assert.match(hexOut, /<a>z<\/a>/);
    });
});

test('hydrateBlogIndexPage preserves static fallback .post-card nodes when listPosts rejects', async () => {
    const initialCardsHtml = [
        '<a class="post-card" href="./post.html?slug=post-1"><h3>Post 1</h3></a>',
        '<a class="post-card" href="./post.html?slug=post-2"><h3>Post 2</h3></a>',
        '<a class="post-card" href="./post.html?slug=post-3"><h3>Post 3</h3></a>'
    ].join('');
    const initialPillsHtml = '<button class="filter-pill is-active" type="button" data-category="all" aria-pressed="true">Todos</button>';

    const gridEl = {
        innerHTML: initialCardsHtml,
        children: [
            { classList: { contains: cls => cls === 'post-card' } },
            { classList: { contains: cls => cls === 'post-card' } },
            { classList: { contains: cls => cls === 'post-card' } }
        ],
        querySelectorAll(sel) {
            return sel === '.post-card' ? this.children : [];
        },
        addEventListener() {}
    };
    const pillsEl = { innerHTML: initialPillsHtml, addEventListener() {} };
    const countEl = { textContent: 'Cargando…' };
    const searchEl = { value: '', addEventListener() {} };

    let refreshCount = 0;
    const doc = {
        querySelector(sel) {
            if (sel === '#blog-grid') return gridEl;
            if (sel === '.filter-pills') return pillsEl;
            if (sel === '.blog-count') return countEl;
            if (sel === '.blog-search-input') return searchEl;
            return null;
        }
    };
    const win = {
        location: { search: '' },
        refreshPortfolioAnimations() { refreshCount += 1; }
    };
    const failingClient = {
        apiBase: '',
        async listPosts() {
            throw new Error('Network unavailable');
        }
    };

    const result = await hydrateBlogIndexPage(failingClient, doc, win);
    assert.deepEqual(result, []);
    assert.equal(gridEl.innerHTML, initialCardsHtml);
    assert.equal(pillsEl.innerHTML, initialPillsHtml);
    assert.equal(countEl.textContent, '3 artículos');
    assert.equal(refreshCount, 1);

    // When there are no pre-rendered fallback cards, failure still shows empty-state cleanly
    const emptyGridEl = {
        innerHTML: '',
        children: [],
        querySelectorAll: () => [],
        addEventListener() {}
    };
    const emptyDoc = {
        querySelector(sel) {
            if (sel === '#blog-grid') return emptyGridEl;
            if (sel === '.filter-pills') return pillsEl;
            if (sel === '.blog-count') return countEl;
            if (sel === '.blog-search-input') return searchEl;
            return null;
        }
    };
    await hydrateBlogIndexPage(failingClient, emptyDoc, win);
    assert.match(emptyGridEl.innerHTML, /class="empty-state"/);
    assert.equal(countEl.textContent, '0 artículos');
});
