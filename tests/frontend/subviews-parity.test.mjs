import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const EXPECTED_PROJECTS = [
    'bayes-iq.html',
    'dentihuesos.html',
    'el-bueno-el-malo-y-el-pixeleado.html',
    'elevador-inclusivo.html',
    'forcequit.html',
    'gastour.html',
    'naskob.html',
    'sam.html',
    'statistical-intelligence-platform.html',
    'taskflow.html',
    'varroadosecalc.html',
    'view.html',
    'wallpaper-picker.html'
];

const EXPECTED_EVENTS = [
    'aniei-hackathon-2024.html',
    'nasa-space-apps-2026.html',
    'qiskit-fall-fest-2025.html',
    'view.html'
];

const LEGACY_BROKEN_MARKERS = [
    'nav-container',
    'blog-hero',
    '--acento',
    'blog-content',
    'blog-section',
    'tech-grid',
    'tech-badge-large',
    'nav-toggle',
    'btn-back',
    'btn-cta'
];

// Assets created in later tasks (Task 3 / Task 4) — referenced now, verified on disk in their respective tasks.
const DEFERRED_LOCAL_TARGETS = new Set([
    '../js/detail-page.js',
    '../js/telemetry.js',
    '../blog/index.html'
]);

function collectSubviewFiles() {
    const projectFiles = fs.readdirSync(path.join(ROOT, 'projects'))
        .filter(f => f.endsWith('.html'))
        .sort()
        .map(f => ({ dir: 'projects', file: f, relPath: path.join('projects', f) }));

    const eventFiles = fs.readdirSync(path.join(ROOT, 'events'))
        .filter(f => f.endsWith('.html'))
        .sort()
        .map(f => ({ dir: 'events', file: f, relPath: path.join('events', f) }));

    return { projectFiles, eventFiles, all: [...projectFiles, ...eventFiles] };
}

test('expected project and event HTML files exist', () => {
    const actualProjects = fs.readdirSync(path.join(ROOT, 'projects')).filter(f => f.endsWith('.html')).sort();
    const actualEvents = fs.readdirSync(path.join(ROOT, 'events')).filter(f => f.endsWith('.html')).sort();

    assert.deepEqual(actualProjects, [...EXPECTED_PROJECTS].sort());
    assert.deepEqual(actualEvents, [...EXPECTED_EVENTS].sort());
});

test('all project and event subviews share the unified cosmic shell and valid local links', () => {
    const { all } = collectSubviewFiles();
    assert.ok(all.length >= 17, `Expected at least 17 subviews, found ${all.length}`);

    for (const entry of all) {
        const fullPath = path.join(ROOT, entry.relPath);
        const html = fs.readFileSync(fullPath, 'utf8');
        const label = entry.relPath;

        // Shared shell primitives
        assert.match(html, /<canvas\b[^>]*class="[^"]*\buniverse\b[^"]*"/i, `${label}: missing <canvas class="universe">`);
        assert.match(html, /<div\b[^>]*class="[^"]*\bgrain\b[^"]*"/i, `${label}: missing .grain`);
        assert.match(html, /<div\b[^>]*class="[^"]*\bcursor-glow\b[^"]*"/i, `${label}: missing .cursor-glow`);
        assert.match(html, /<header\b[^>]*class="[^"]*\btopbar\b[^"]*"/i, `${label}: missing .topbar`);
        assert.match(html, /<nav\b[^>]*class="[^"]*\bmobile-nav\b[^"]*"/i, `${label}: missing .mobile-nav`);
        assert.match(html, /<button\b[^>]*class="[^"]*\btopbar-menu-btn\b[^"]*"/i, `${label}: missing .topbar-menu-btn`);
        assert.match(html, /<footer\b[^>]*class="[^"]*\bfooter\b[^"]*"/i, `${label}: missing .footer`);
        assert.match(html, /<div\b[^>]*class="[^"]*\bscroll-progress\b[^"]*"/i, `${label}: missing .scroll-progress`);

        // Shared navigation links
        assert.match(html, /href="\.\.\/index\.html"/, `${label}: missing link to ../index.html`);
        assert.match(html, /href="\.\.\/index\.html#manifiesto"/, `${label}: missing link to ../index.html#manifiesto`);
        assert.match(html, /href="\.\.\/index\.html#trabajo"/, `${label}: missing link to ../index.html#trabajo`);
        assert.match(html, /href="\.\.\/index\.html#trayectoria"/, `${label}: missing link to ../index.html#trayectoria`);
        assert.match(html, /href="\.\.\/blog\/index\.html"/, `${label}: missing link to ../blog/index.html`);

        // Stylesheet & scripts
        assert.match(html, /<link\b[^>]*href="\.\.\/style\.css"/i, `${label}: missing ../style.css`);
        assert.match(html, /<script\b[^>]*src="https:\/\/cdn\.jsdelivr\.net\/npm\/gsap@3\.13\.0\/dist\/gsap\.min\.js"/i, `${label}: missing GSAP script`);
        assert.match(html, /<script\b[^>]*src="https:\/\/cdn\.jsdelivr\.net\/npm\/gsap@3\.13\.0\/dist\/ScrollTrigger\.min\.js"/i, `${label}: missing ScrollTrigger script`);
        assert.match(html, /<script\b[^>]*src="\.\.\/script\.js"/i, `${label}: missing ../script.js`);
        assert.match(html, /<script\b[^>]*type="module"[^>]*src="\.\.\/js\/detail-page\.js"/i, `${label}: missing ../js/detail-page.js`);
        assert.match(html, /<script\b[^>]*type="module"[^>]*src="\.\.\/js\/telemetry\.js"/i, `${label}: missing ../js/telemetry.js`);

        // Absence of legacy broken classes/variables
        for (const marker of LEGACY_BROKEN_MARKERS) {
            assert.equal(
                html.includes(marker),
                false,
                `${label}: must not contain legacy marker "${marker}"`
            );
        }

        // Entity / dynamic template attributes on <main>
        const slug = entry.file.replace(/\.html$/, '');
        if (entry.file === 'view.html') {
            const expectedKind = entry.dir === 'projects' ? 'project' : 'event';
            assert.match(
                html,
                new RegExp(`<main\\b[^>]*data-detail-view="${expectedKind}"`, 'i'),
                `${label}: view.html must declare data-detail-view="${expectedKind}"`
            );
            assert.match(html, /id="dynamic-detail-root"/, `${label}: view.html must contain #dynamic-detail-root`);
        } else {
            const expectedEntityType = entry.dir === 'projects' ? 'project' : 'event';
            assert.match(
                html,
                new RegExp(`<main\\b[^>]*data-entity-type="${expectedEntityType}"[^>]*data-entity-slug="${slug}"`, 'i'),
                `${label}: <main> must declare data-entity-type="${expectedEntityType}" and data-entity-slug="${slug}"`
            );
        }

        // Validate all local src="..." and href="..." attributes outside <code> examples and HTML comments
        const htmlWithoutCommentsOrCode = html
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, '');
        const attrMatches = htmlWithoutCommentsOrCode.matchAll(/\b(?:src|href)="([^"]+)"/gi);
        for (const match of attrMatches) {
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
            const cleanTarget = target.split('#')[0].split('?')[0];
            if (!cleanTarget || DEFERRED_LOCAL_TARGETS.has(cleanTarget)) {
                continue;
            }
            const resolved = path.resolve(path.dirname(fullPath), cleanTarget);
            assert.equal(
                fs.existsSync(resolved),
                true,
                `${label}: broken local reference "${target}" (resolved to ${resolved})`
            );
        }
    }
});

test('projects/naskob.html documents both repositories, recognition, and technical architecture', () => {
    const html = fs.readFileSync(path.join(ROOT, 'projects/naskob.html'), 'utf8');
    assert.match(html, /NasKob\s*·\s*Rotaci[oó]n Resiliente/);
    assert.match(html, /Menci[oó]n Honor[ií]fica/i);
    assert.match(html, /NASA Space Apps Challenge 2026/i);
    assert.ok(html.includes('https://github.com/EmmanuelEUG/naskob-frontend.git'), 'Missing naskob-frontend repo URL');
    assert.ok(html.includes('https://github.com/EmmanuelEUG/naskov-api.git'), 'Missing naskov-api repo URL');
    assert.ok(html.includes('../img/logo-naskob.png'), 'Missing ../img/logo-naskob.png');
    assert.match(html, /art-naskob[\s\S]*naskob-orbit/);
    assert.match(html, /NASA POWER/i);
    assert.match(html, /GPM IMERG/i);
    assert.match(html, /Monte Carlo[\s\S]*B\s*=\s*1000/i);
    assert.match(html, /Gemini Flash Lite/i);
    assert.match(html, /offline-first/i);
});

test('events/nasa-space-apps-2026.html includes cosmic art badge and explicit photo replacement comment', () => {
    const html = fs.readFileSync(path.join(ROOT, 'events/nasa-space-apps-2026.html'), 'utf8');
    assert.match(html, /NASA Space Apps Challenge 2026/);
    assert.match(html, /class="[^"]*\bevent-cosmic-art\b[^"]*"/);
    assert.match(html, /class="[^"]*\bevent-cosmic-badge\b[^"]*"/);
    assert.ok(
        html.includes('<!-- FOTO PERSONALIZADA NASA SPACE APPS: reemplaza .event-cosmic-art por <img src="../img/tu-foto-nasa.jpg" alt="NASA Space Apps Challenge 2026"> cuando tengas la foto -->'),
        'Expected explicit HTML comment for custom NASA Space Apps photo'
    );
});

test('existing events preserve their original photography', () => {
    const aniei = fs.readFileSync(path.join(ROOT, 'events/aniei-hackathon-2024.html'), 'utf8');
    const qiskit = fs.readFileSync(path.join(ROOT, 'events/qiskit-fall-fest-2025.html'), 'utf8');

    assert.ok(aniei.includes('../img/congresoaniei.jpeg'), 'Expected ANIEI event photo');
    assert.ok(qiskit.includes('../img/kiskitFallFest.png'), 'Expected Qiskit event photo');
});
