import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();

const REQUIRED_ROOT_FILES = [
    'index.html',
    'style.css',
    'script.js',
    'README.md',
    '.gitignore',
    'img/logo-kotlin.svg',
    'img/logo-naskob.png'
];

const REQUIRED_GITIGNORE_PATTERNS = [
    'cms/',
    '.superpowers/',
    'cms-api/.venv/',
    'cms-api/*.db',
    'cms-api/media/',
    'cms-studio/node_modules/',
    'cms-studio/dist/',
    '.env',
    '__pycache__/',
    '.pytest_cache/',
    'node_modules/'
];

const REQUIRED_CSS_SELECTORS = [
    '.skill-ribbon',
    '.detail-hero',
    '.detail-meta-bar',
    '.tech-pill',
    '.detail-grid',
    '.detail-section',
    '.feature-grid',
    '.feature-card',
    '.code-frame',
    '.callout-box',
    '.toc-rail',
    '.project-filter-bar',
    '.art-naskob',
    '.event-cosmic-art',
    '.blog-controls',
    '.blog-grid',
    '.post-card',
    '.filter-pills'
];

test('root portfolio structure is restored and myLandingPage-main is removed', () => {
    for (const relPath of REQUIRED_ROOT_FILES) {
        const fullPath = path.join(ROOT, relPath);
        assert.equal(fs.existsSync(fullPath), true, `Expected ${relPath} to exist at repo root`);
    }

    assert.equal(
        fs.existsSync(path.join(ROOT, 'myLandingPage-main')),
        false,
        'Expected temporary myLandingPage-main/ folder to be removed'
    );
});

test('new logo assets are valid SVG and PNG files', () => {
    const kotlinSvg = fs.readFileSync(path.join(ROOT, 'img/logo-kotlin.svg'), 'utf8');
    assert.match(kotlinSvg, /<svg[\s>]/i);
    assert.match(kotlinSvg, /viewBox=/);
    assert.ok(kotlinSvg.length > 100, 'Expected non-trivial SVG geometry');

    const naskobPng = fs.readFileSync(path.join(ROOT, 'img/logo-naskob.png'));
    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.equal(
        naskobPng.subarray(0, 8).equals(pngSignature),
        true,
        'Expected img/logo-naskob.png to have valid PNG signature'
    );
});

test('.gitignore excludes cms/, tooling artifacts, and secrets', () => {
    const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
    const lines = gitignore
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => line && !line.startsWith('#'));

    for (const pattern of REQUIRED_GITIGNORE_PATTERNS) {
        assert.equal(
            lines.includes(pattern),
            true,
            `Expected .gitignore to contain "${pattern}"`
        );
    }
});

test('style.css defines shared editorial, detail, blog, and cosmic art primitives', () => {
    const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
    for (const selector of REQUIRED_CSS_SELECTORS) {
        assert.equal(
            css.includes(selector),
            true,
            `Expected style.css to include selector "${selector}"`
        );
    }
    assert.match(css, /\.skill-ribbon[\s\S]*auto-fit|repeat\(\s*7|\.skill-ribbon\s*\{[^}]*grid-template-columns/);
});

test('script.js exposes window.refreshPortfolioAnimations and handles missing or active GSAP safely', () => {
    const scriptSource = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');
    assert.match(scriptSource, /window\.refreshPortfolioAnimations\s*=/);

    const makeFakeElement = () => ({
        style: { setProperty() {}, transform: '' },
        classList: { add() {}, remove() {}, toggle() {} },
        setAttribute() {},
        getAttribute() { return null; },
        addEventListener() {},
        querySelector() { return null; },
        querySelectorAll() { return []; },
        getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
    });

    const runWithEnv = ({ withGsap }) => {
        const listeners = {};
        const killedTriggers = [];
        let refreshCalls = 0;
        const fakeCards = [makeFakeElement(), makeFakeElement()];
        fakeCards[0].style.opacity = '0';

        const windowObj = {
            innerWidth: 1280,
            innerHeight: 800,
            scrollY: 0,
            matchMedia: () => ({ matches: false }),
            addEventListener(type, fn) {
                listeners[type] = listeners[type] || [];
                listeners[type].push(fn);
            },
            removeEventListener() {}
        };

        if (withGsap) {
            windowObj.gsap = {
                registerPlugin() {},
                from() {},
                to() {},
                fromTo(targets, _fromVars, toVars) {
                    const list = Array.isArray(targets) ? targets : [targets];
                    for (const el of list) {
                        if (el && el.style && toVars && 'opacity' in toVars) {
                            el.style.opacity = String(toVars.opacity);
                        }
                    }
                },
                set(targets, vars) {
                    const list = Array.isArray(targets) ? targets : [targets];
                    for (const el of list) {
                        if (el && el.style && vars && 'opacity' in vars) {
                            el.style.opacity = String(vars.opacity);
                        }
                    }
                },
                utils: {
                    toArray(sel) {
                        if (typeof sel === 'string' && sel.includes('.project-card')) {
                            return fakeCards;
                        }
                        return [];
                    }
                }
            };
            windowObj.ScrollTrigger = {
                create() { return { kill() {} }; },
                getAll() {
                    return [{ vars: { 'data-dynamic': true }, kill() { killedTriggers.push('killed'); } }];
                },
                refresh() { refreshCalls += 1; }
            };
        }

        const documentObj = {
            documentElement: { scrollHeight: 2000 },
            body: makeFakeElement(),
            addEventListener(type, fn) {
                listeners[type] = listeners[type] || [];
                listeners[type].push(fn);
            },
            querySelector(sel) {
                if (sel === '.universe') return null;
                return makeFakeElement();
            },
            querySelectorAll(sel) {
                if (sel.includes('.project-card') || sel.includes('.reveal')) return fakeCards;
                return [];
            }
        };

        const context = vm.createContext({
            window: windowObj,
            document: documentObj,
            console,
            gsap: windowObj.gsap,
            ScrollTrigger: windowObj.ScrollTrigger
        });
        context.globalThis = context;
        windowObj.window = windowObj;

        vm.runInContext(scriptSource, context);
        assert.equal(typeof windowObj.refreshPortfolioAnimations, 'function');

        for (const fn of listeners.DOMContentLoaded || []) {
            fn();
        }
        assert.doesNotThrow(() => windowObj.refreshPortfolioAnimations());

        if (withGsap) {
            assert.ok(refreshCalls >= 1, 'Expected ScrollTrigger.refresh() to be called');
        } else {
            assert.equal(fakeCards[0].style.opacity, '1', 'Expected opacity fallback when GSAP is absent');
        }
    };

    runWithEnv({ withGsap: false });
    runWithEnv({ withGsap: true });
});
