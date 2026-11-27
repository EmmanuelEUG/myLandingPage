# Portafolio Inmersivo, Blog Dev y CMS Hexagonal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unificar el portafolio con temática galaxia (sumando Kotlin, las 12 vistas de proyectos con NasKob, el evento NASA Space Apps 2026 con Mención Honorífica y un Blog Dev dinámico), respaldado por un backend `cms-api` en FastAPI con Arquitectura Hexagonal listo para AWS SaaS y una UI original `cms-studio` en React/TypeScript.

**Architecture:** Portafolio estático en la raíz conectado mediante un cliente HTTP con fallback local (`js/cms-client.js` -> `data/*.json`), alimentado en vivo por `cms-api` (`domain / application / infrastructure / entrypoints` en FastAPI + SQLite/PostgreSQL + JWT + almacenamiento multimedia por puerto) y administrado desde `cms-studio` (React 19 + TS + Vite en estética Galaxia con Login, Métricas, Editor de Posts/Borradores y Gestor de Secciones de la Landing).

**Tech Stack:** HTML5 / CSS3 / Vanilla ES Modules / Three.js / GSAP (`index.html`, `projects/`, `events/`, `blog/`); Python 3.14 / FastAPI / Pydantic v2 / SQLAlchemy 2.0 / PyJWT / pytest (`cms-api/`); React 19 / TypeScript / Vite (`cms-studio/`).

**Spec:** [2026-11-27-portfolio-blog-cms-design.md](file:///home/emma/Proyectos/immersive-portfolio/docs/superpowers/specs/2026-11-27-portfolio-blog-cms-design.md)

## Global Constraints

- Entorno local verificado: Python `3.14.8`, Node `v26.11.1`, npm `12.2.1`; todas las dependencias Python deben instalarse limpiamente en Python 3.14.
- Paleta visual y tipografía unificada en todo el ecosistema: `--ink: #080711`, `--paper: #f0eef6`, `--muted: #8e8a9e`, `--cyan: #91f1ef`, `--violet: #a78bfa`, `--pink: #f2a2ce`, fuentes `Manrope` y `DM Mono`.
- `cms-api/src/domain/` tendrá **cero** imports de FastAPI, Pydantic, SQLAlchemy, Boto3 o sistema de archivos.
- Mutaciones administrativas protegidas con JWT Bearer; `CMS_ALLOW_REGISTRATION=false` por defecto; validación estricta de MIME, extensión y tamaño máximo (5 MB) en uploads; sanitización anti-XSS al renderizar Markdown y bloques en cliente.
- Respaldo offline/estático garantizado: si `cms-api` no responde, `index.html`, `projects/*.html`, `events/*.html` y `blog/` renderizan HTML inicial + `data/*.json` sin pantallas en blanco ni promesas sin capturar.
- `cms/` permanece intacto en disco y excluido en `.gitignore`; prohibido copiar código, estilos, marcas o esquemas wire de los repos de referencia.

## Review Focus

- **GSAP ScrollTrigger tras hidratación dinámica:** Cuando `landing-hydrate.js` reemplaza tarjetas del DOM después de la carga inicial, `window.refreshPortfolioAnimations()` debe re-vincular ScrollTrigger para que ninguna tarjeta quede atascada en `opacity: 0`.
- **Fallback y timeout cuando `cms-api` no está disponible:** `cms-client.js` debe abortar peticiones lentas/caídas y caer a `data/*.json`, mientras `telemetry.js` ignora fallos de red silenciosamente.
- **Inyección XSS en el Dev Blog:** Etiquetas `<script>`, atributos `on*=` o URLs `javascript:` en Markdown o bloques del CMS deben ser neutralizados por `blog-renderer.js` antes de insertarse al DOM.
- **Seguridad SaaS en Auth y máquina de estados de `BlogPost`:** `POST /api/v1/auth/register` debe devolver `403` si `CMS_ALLOW_REGISTRATION=false`, `/api/v1/admin/*` debe rechazar tokens ausentes/inválidos con `401`, y publicar un post sin slug válido debe devolver `422` en formato RFC 9457.
- **Uploads maliciosos o fuera de límite:** Subir archivos con extensión no permitida, MIME incongruente, path traversal (`../`) o tamaño mayor a 5 MB a `POST /api/v1/admin/media` debe rechazarse con `415`/`413`/`422` RFC 9457 antes de tocar disco.

---

## Fase 1 — Portafolio, Vistas Unificadas, Kotlin, NASA/NasKob y Blog Dev

### Task 1: Restaurar raíz del repo, `.gitignore`, assets nuevos y CSS/JS compartido

**Files:**
- Create: `.gitignore`
- Move/Restore: `myLandingPage-main/*` -> raíz (`index.html`, `style.css`, `script.js`, `README.md`, `img/`, `projects/`, `events/`) y eliminar carpeta vacía `myLandingPage-main/`
- Create: `img/logo-kotlin.svg`, `img/logo-naskob.png` (desde `/home/emma/Proyectos/NasKob/naskobFrontPruebasPush-main/public/logo-naskob.png`)
- Modify: `style.css`, `script.js`
- Test: `tests/frontend/assets-and-styles.test.mjs`

**Interfaces:**
- Produces en `style.css`: clases compartidas `.detail-hero`, `.detail-meta-bar`, `.tech-pill`, `.detail-grid`, `.detail-section`, `.feature-grid`, `.feature-card`, `.code-frame`, `.callout-box`, `.toc-rail`, `.blog-controls`, `.blog-grid`, `.post-card`, `.filter-pills`, `.project-filter-bar`, `.event-cosmic-art` y `.skill-ribbon` adaptable a 7+ ítems.
- Produces en `script.js`: `window.refreshPortfolioAnimations(): void` para limpiar/recrear triggers GSAP tras inyecciones dinámicas del DOM.

- [ ] **Step 1: Escribir la prueba estructural de raíz, assets y hook GSAP**
  Crear `tests/frontend/assets-and-styles.test.mjs` usando `node:test` y `node:assert` verificando: existencia de `index.html`, `style.css`, `script.js`, `img/logo-kotlin.svg`, `img/logo-naskob.png`, `.gitignore` ignorando `cms/`, ausencia de `myLandingPage-main/`, presencia de `.detail-hero`, `.post-card`, `.event-cosmic-art` en `style.css` y exportación de `window.refreshPortfolioAnimations` en `script.js`.
- [ ] **Step 2: Ejecutar la prueba y verificar que falla**
  Run: `node --test tests/frontend/assets-and-styles.test.mjs`
  Expected: FAIL (archivos aún dentro de `myLandingPage-main/` y clases/hook ausentes).
- [ ] **Step 3: Restaurar archivos a la raíz, crear `.gitignore` e incorporar assets**
  Mover `myLandingPage-main/*` a la raíz restaurando rutas limpias con `git`, copiar `logo-naskob.png`, generar `img/logo-kotlin.svg` con geometría oficial estilizada para tema oscuro, y añadir `.gitignore` (`cms/`, `cms-api/.venv/`, `cms-api/*.db`, `cms-api/media/`, `cms-studio/node_modules/`, `cms-studio/dist/`, `.env`, `__pycache__/`, `.pytest_cache/`).
- [ ] **Step 4: Extender `style.css` y `script.js`**
  Añadir en `style.css` el sistema compartido para vistas de detalle, blog, filtros, badges, callouts, tablas de contenidos, bloques de código y arte espacial (`art-naskob`, `event-cosmic-art`); añadir en `script.js` la función `window.refreshPortfolioAnimations()` y soporte de navegación/accesibilidad reutilizable en todas las páginas.
- [ ] **Step 5: Ejecutar prueba y verificar que pasa**
  Run: `node --test tests/frontend/assets-and-styles.test.mjs`
  Expected: PASS.
- [ ] **Step 6: Commit**
  `git add .gitignore style.css script.js img/ tests/frontend/assets-and-styles.test.mjs && git commit -m "chore: restore root structure and share galaxy css/js primitives"`

---

### Task 2: Unificar las 13 vistas existentes + crear `naskob.html`, `nasa-space-apps-2026.html` y `view.html` dinámicos

**Files:**
- Modify: las 11 páginas existentes en `projects/*.html` y 2 en `events/*.html`
- Create: `projects/naskob.html`, `projects/view.html`, `events/nasa-space-apps-2026.html`, `events/view.html`
- Test: `tests/frontend/subviews-parity.test.mjs`

**Interfaces:**
- Consumes: `../style.css`, `../script.js`, `../js/cms-config.js`, `../js/cms-client.js`, `../js/detail-page.js`, `../js/telemetry.js`.
- Produces: páginas de proyecto (`data-entity-type="project" data-entity-slug="..."`) y evento (`data-entity-type="event" data-entity-slug="..."`), más plantillas dinámicas `projects/view.html` y `events/view.html`.

- [ ] **Step 1: Escribir prueba de paridad temática y enlaces para todas las subvistas**
  Crear `tests/frontend/subviews-parity.test.mjs` que recorre todos los `.html` en `projects/` y `events/` validando: presencia de `<canvas class="universe">`, `.topbar`, enlace a `../blog/index.html`, `.footer`, carga de `../style.css` y `../script.js`, ausencia de clases heredadas rotas (`.nav-container`, `.blog-hero`, `--acento`), validez de todos los `src`/`href` locales, presencia en `projects/naskob.html` de ambos repositorios (`naskob-frontend` y `naskov-api`) y mención honorífica, y comentario HTML explícito de foto personalizada en `events/nasa-space-apps-2026.html`.
- [ ] **Step 2: Ejecutar prueba para confirmar fallo inicial**
  Run: `node --test tests/frontend/subviews-parity.test.mjs`
  Expected: FAIL.
- [ ] **Step 3: Reescribir las 11 vistas de proyectos y 2 de eventos con la plantilla espacial unificada**
  Conservar todo el contenido técnico real de cada proyecto y evento dentro de la nueva estructura `.topbar` + `.detail-hero` + `.detail-body` + `.footer`, añadiendo `data-entity-type` y `data-entity-slug` para permitir hidratación futura desde el CMS.
- [ ] **Step 4: Crear `projects/naskob.html`, `events/nasa-space-apps-2026.html`, `projects/view.html` y `events/view.html`**
  Documentar en `projects/naskob.html` el sistema **NasKob · Rotación Resiliente** (Mención Honorífica NASA Space Apps 2026, `naskob-frontend`, `naskov-api`, NASA POWER/GPM IMERG, Monte Carlo $B=1000$, Gemini Flash Lite, PWA offline-first); crear `events/nasa-space-apps-2026.html` con `.event-cosmic-art` y el comentario `<!-- FOTO PERSONALIZADA NASA SPACE APPS: ... -->`; crear `projects/view.html` y `events/view.html` para elementos dinámicos creados desde `cms-studio`.
- [ ] **Step 5: Ejecutar prueba y verificar que pasa**
  Run: `node --test tests/frontend/subviews-parity.test.mjs`
  Expected: PASS.
- [ ] **Step 6: Commit**
  `git add projects/ events/ tests/frontend/subviews-parity.test.mjs && git commit -m "feat: unify project and event subviews with galaxy theme and add NasKob + NASA Space Apps"`

---

### Task 3: Actualizar `index.html`, snapshots `data/*.json` y capa cliente (`cms-config.js`, `cms-client.js`, `landing-hydrate.js`, `detail-page.js`, `telemetry.js`)

**Files:**
- Modify: `index.html`
- Create: `data/portfolio.json`, `data/blog-posts.json`, `js/cms-config.js`, `js/cms-client.js`, `js/landing-hydrate.js`, `js/detail-page.js`, `js/telemetry.js`
- Test: `tests/frontend/cms-client.test.mjs`

**Interfaces:**
- `resolveApiBase(locationObj, documentObj): string` en `js/cms-config.js`.
- `createCmsClient({ apiBase, fetchImpl, timeoutMs, fallbackBase })` en `js/cms-client.js` con métodos `getPortfolio()`, `listPosts(params)`, `getPostBySlug(slug)`, `getProjectBySlug(slug)`, `getEventBySlug(slug)`.
- `hydrateLanding(client, documentObj)` en `js/landing-hydrate.js` (reemplaza declarativamente `#manifiesto`, `#expertise`, `#trabajo`, `#trayectoria`, `#credenciales`, `#blog` e invoca `window.refreshPortfolioAnimations()`, preservando `art_theme` y filtros por categoría/todos los proyectos).
- `trackPageTelemetry(apiBase, documentObj, windowObj)` en `js/telemetry.js` (envía `pageview` y `dwell` vía `navigator.sendBeacon`/`fetch(..., { keepalive: true })` con manejo silencioso de errores).

- [ ] **Step 1: Escribir pruebas unitarias para `cms-config`, `cms-client` (incl. fallback/timeout), `landing-hydrate` y `telemetry`**
  Crear `tests/frontend/cms-client.test.mjs` verificando: (a) resolución de URL local vs meta/config de producción AWS; (b) fallback automático a `data/portfolio.json` cuando `fetch` lanza error o excede timeout; (c) preservación de `art_theme` y llamada a `refreshPortfolioAnimations` en hidratación; (d) `telemetry.js` nunca lanza excepciones no capturadas si la red falla.
- [ ] **Step 2: Ejecutar prueba y confirmar fallo**
  Run: `node --test tests/frontend/cms-client.test.mjs`
  Expected: FAIL.
- [ ] **Step 3: Actualizar `index.html` y generar `data/portfolio.json` + `data/blog-posts.json`**
  Corregir todas las rutas `../` a `./`; añadir enlace `Blog` en `.topbar nav`; sumar **Kotlin** a `#expertise`; incorporar **NasKob** + acceso completo/filtrable a los **12 proyectos**; sumar **NASA Space Apps Challenge 2026 (Mención Honorífica)** con `.event-cosmic-art` comentado; completar las **8 certificaciones** y enlace real a Google Drive; añadir sección `06 — Dev Blog` y actualizar `.side-index` a `07`. Poblar `data/portfolio.json` y `data/blog-posts.json` con esos mismos datos reales y 3 artículos iniciales.
- [ ] **Step 4: Implementar `js/cms-config.js`, `js/cms-client.js`, `js/landing-hydrate.js`, `js/detail-page.js` y `js/telemetry.js`**
  Implementar cada módulo con responsabilidades separadas y exports ES para navegador y pruebas Node.
- [ ] **Step 5: Ejecutar pruebas y validar**
  Run: `node --test tests/frontend/cms-client.test.mjs`
  Expected: PASS.
- [ ] **Step 6: Commit**
  `git add index.html data/ js/ tests/frontend/cms-client.test.mjs && git commit -m "feat: add Kotlin, 12 projects, 8 credentials, NASA event, and CMS hydration client"`

---

### Task 4: Construir el Dev Blog (`blog/index.html`, `blog/post.html`, `blog-renderer.js`, `blog-page.js`, posts iniciales `.md`)

**Files:**
- Create: `blog/index.html`, `blog/post.html`, `js/blog-renderer.js`, `js/blog-page.js`, `blog/posts/arquitectura-naskob-nasa-space-apps.md`, `blog/posts/arquitectura-hexagonal-fastapi.md`, `blog/posts/kotlin-compose-offline-first.md`
- Test: `tests/frontend/blog-renderer.test.mjs`

**Interfaces:**
- Consumes: `CmsClient` (`js/cms-client.js`), `window.refreshPortfolioAnimations()` (`script.js`), `trackPageTelemetry()` (`js/telemetry.js`).
- Produces: `renderPostContent(post): { html: string, toc: Array<{ id: string, text: string, level: number }> }`, `filterPosts(posts, { query, category, tag })`, `sanitizeHtml(raw)` en `js/blog-renderer.js`.

- [ ] **Step 1: Escribir pruebas unitarias para `blog-renderer.js` (Markdown, bloques, TOC y sanitización XSS)**
  Crear `tests/frontend/blog-renderer.test.mjs` verificando: render de bloques CMS (`h2`, `h3`, `paragraph`, `code`, `callout`, `list`, `quote`, `image`, `divider`), render de Markdown con fenced code blocks, extracción de TOC, filtrado de posts por query/tag/categoría, y bloqueo estricto de `<script>`, `onerror=` y `javascript:` URLs.
- [ ] **Step 2: Ejecutar prueba y confirmar fallo**
  Run: `node --test tests/frontend/blog-renderer.test.mjs`
  Expected: FAIL.
- [ ] **Step 3: Implementar `js/blog-renderer.js`, `js/blog-page.js` y crear los 3 posts `.md` iniciales**
  Implementar parser Markdown + renderizador unificado de bloques con resaltado ligero de sintaxis, escape/sanitización estricta, generación automática de IDs para TOC y actualización dinámica de `document.title` y meta descripción.
- [ ] **Step 4: Crear `blog/index.html` y `blog/post.html`**
  Construir ambas páginas con `.universe`, `.topbar`, buscador y filtros en `blog/index.html`, riel lateral TOC + barra de progreso de lectura en `blog/post.html`, conectando `cms-client.js` y `telemetry.js`.
- [ ] **Step 5: Ejecutar todas las pruebas frontend**
  Run: `node --test tests/frontend/*.test.mjs`
  Expected: PASS en todas las pruebas.
- [ ] **Step 6: Commit**
  `git add blog/ js/blog-renderer.js js/blog-page.js tests/frontend/blog-renderer.test.mjs && git commit -m "feat: add cosmic Dev Blog with safe Markdown/block rendering and filters"`

---

## Fase 2 — `cms-api`: Backend FastAPI Hexagonal (AWS SaaS-Ready)

### Task 5: Bootstrap `cms-api/` y capa `domain/` pura

**Files:**
- Create: `cms-api/requirements.txt`, `cms-api/.env.example`, `cms-api/pytest.ini`, `cms-api/src/__init__.py`, `cms-api/src/domain/__init__.py`, `cms-api/src/domain/errors.py`, `cms-api/src/domain/value_objects.py`, `cms-api/src/domain/entities.py`
- Test: `cms-api/tests/unit/test_domain.py`

**Interfaces:**
- Produces: `DomainError`, `NotFoundError`, `ConflictError`, `ValidationDomainError`, `UnauthorizedError`, `ForbiddenError`, `MediaRejectedError`; `Slug`, `MetricsPeriod`; `User`, `UserRole`, `BlogPost`, `PostStatus`, `ContentBlock`, `LandingProfile`, `SkillItem`, `ProjectItem`, `EventItem`, `CredentialItem`, `MediaAsset`, `TelemetryEvent`, `MetricsDashboard`.

- [ ] **Step 1: Preparar entorno virtual e instalar dependencias Python 3.14**
  Crear `cms-api/requirements.txt` (`fastapi`, `uvicorn[standard]`, `sqlalchemy`, `pydantic`, `pydantic-settings`, `pyjwt`, `python-multipart`, `httpx`, `pytest`, `psycopg[binary]` opcional o documentado para RDS) y verificar instalación limpia en `cms-api/.venv`.
- [ ] **Step 2: Escribir pruebas unitarias de dominio (reglas, estados, aislamiento de imports)**
  Crear `cms-api/tests/unit/test_domain.py` cubriendo: normalización/validación de `Slug`, máquina de estados `PostStatus` (rechazando publicar sin título o slug), cálculo de `reading_time_min`, y verificación AST asegurando cero imports prohibidos (`fastapi`, `pydantic`, `sqlalchemy`, `boto3`, `os`, `pathlib`) dentro de `cms-api/src/domain/`.
- [ ] **Step 3: Ejecutar prueba y verificar fallo**
  Run: `cms-api/.venv/bin/pytest cms-api/tests/unit/test_domain.py -v`
  Expected: FAIL.
- [ ] **Step 4: Implementar `errors.py`, `value_objects.py`, `entities.py` y `.env.example`**
  Implementar entidades dataclasses puras, invariantes de dominio y archivo `.env.example` documentando `CMS_DATABASE_URL`, `CMS_JWT_SECRET`, `CMS_ADMIN_EMAIL`, `CMS_ADMIN_PASSWORD`, `CMS_ALLOW_REGISTRATION=false`, `CMS_MEDIA_BACKEND=local`, `CMS_CORS_ORIGINS`, `CMS_TELEMETRY_SALT`.
- [ ] **Step 5: Ejecutar prueba de dominio y verificar PASS**
  Run: `cms-api/.venv/bin/pytest cms-api/tests/unit/test_domain.py -v`
  Expected: PASS.
- [ ] **Step 6: Commit**
  `git add cms-api/requirements.txt cms-api/.env.example cms-api/pytest.ini cms-api/src/domain/ cms-api/tests/unit/test_domain.py && git commit -m "feat(cms-api): implement pure hexagonal domain entities and invariants"`

---

### Task 6: Capa `application/` (Puertos y Casos de Uso)

**Files:**
- Create: `cms-api/src/application/__init__.py`, `cms-api/src/application/ports/__init__.py`, `cms-api/src/application/ports/repositories.py`, `cms-api/src/application/ports/services.py`, `cms-api/src/application/use_cases/__init__.py`, `cms-api/src/application/use_cases/auth.py`, `cms-api/src/application/use_cases/posts.py`, `cms-api/src/application/use_cases/landing.py`, `cms-api/src/application/use_cases/media.py`, `cms-api/src/application/use_cases/metrics.py`
- Test: `cms-api/tests/unit/test_use_cases.py`

**Interfaces:**
- Consumes: entidades y errores de `domain/`.
- Produces: Protocols `UserRepositoryPort`, `PostRepositoryPort`, `LandingRepositoryPort`, `MediaRepositoryPort`, `TelemetryRepositoryPort`, `MediaStoragePort`, `TokenServicePort`, `PasswordHasherPort`, `TelemetryHasherPort`, `SnapshotExportPort`; Casos de uso `LoginUser`, `RegisterUser`, `GetCurrentUser`, `ListPublicPosts`, `GetPublicPost`, `ListAdminPosts`, `UpsertPost`, `TransitionPostStatus`, `DeletePost`, `GetPublicPortfolio`, `UpdateProfile`, `UpsertSectionItem`, `DeleteSectionItem`, `ReorderSectionItems`, `UploadMediaAsset`, `ListMediaAssets`, `DeleteMediaAsset`, `CollectTelemetry`, `GetMetricsDashboard`, `ExportMetricsCsv`, `SyncStaticSnapshots`.

- [ ] **Step 1: Escribir pruebas unitarias de casos de uso con repositorios in-memory**
  Crear `cms-api/tests/unit/test_use_cases.py` probando: bloqueo de `RegisterUser` cuando `allow_registration=False` (`ForbiddenError`), login exitoso y fallido, flujo completo borrador -> revisión -> publicado, CRUD + reordenamiento de secciones landing, rechazo en `UploadMediaAsset` por MIME/extensión no permitida o tamaño > 5 MB, y cálculo de métricas/rebote en `GetMetricsDashboard`.
- [ ] **Step 2: Ejecutar prueba y verificar fallo**
  Run: `cms-api/.venv/bin/pytest cms-api/tests/unit/test_use_cases.py -v`
  Expected: FAIL.
- [ ] **Step 3: Definir los puertos y escribir cada caso de uso**
  Implementar contratos `typing.Protocol` en `ports/` y casos de uso cohesivos de propósito único en `use_cases/`.
- [ ] **Step 4: Ejecutar pruebas unitarias de aplicación**
  Run: `cms-api/.venv/bin/pytest cms-api/tests/unit/test_use_cases.py -v`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add cms-api/src/application/ cms-api/tests/unit/test_use_cases.py && git commit -m "feat(cms-api): add application ports and use cases"`

---

### Task 7: Capa `infrastructure/` (SQLAlchemy SQLite/PostgreSQL, Seguridad, MediaStorage, Snapshot Exporter y Seed)

**Files:**
- Create: `cms-api/src/infrastructure/__init__.py`, `cms-api/src/infrastructure/config.py`, `cms-api/src/infrastructure/db/models.py`, `cms-api/src/infrastructure/db/session.py`, `cms-api/src/infrastructure/repositories/sqlalchemy_repositories.py`, `cms-api/src/infrastructure/security/auth_services.py`, `cms-api/src/infrastructure/storage/media_storage.py`, `cms-api/src/infrastructure/snapshot/json_exporter.py`, `cms-api/src/infrastructure/seed/bootstrap_seed.py`
- Test: `cms-api/tests/integration/test_infrastructure.py`

**Interfaces:**
- Consumes: puertos de `application/ports/` y `data/portfolio.json` + `data/blog-posts.json` para seeding inicial.
- Produces: `CmsSettings`, `build_engine_and_session()`, `SqlAlchemyUserRepository`, `SqlAlchemyPostRepository`, `SqlAlchemyLandingRepository`, `SqlAlchemyMediaRepository`, `SqlAlchemyTelemetryRepository`, `Pbkdf2PasswordHasher`, `JwtTokenService`, `SaltedSha256TelemetryHasher`, `LocalMediaStorageAdapter`, `S3MediaStorageAdapter`, `FilesystemSnapshotExporter`, `bootstrap_seed()`.

- [ ] **Step 1: Escribir pruebas de integración de infraestructura**
  Crear `cms-api/tests/integration/test_infrastructure.py` verificando: creación automática de tablas SQLite, seed idempotente (7 lenguajes con Kotlin, 12 proyectos con NasKob, 3 eventos con NASA Space Apps, 8 credenciales, 3 posts, 1 admin), round-trip de guardado/reordenamiento en SQLAlchemy, firma y expiración JWT + PBKDF2, rechazo de path traversal y guardado seguro en `LocalMediaStorageAdapter`, y exportación coherente en `FilesystemSnapshotExporter`.
- [ ] **Step 2: Ejecutar prueba y verificar fallo**
  Run: `cms-api/.venv/bin/pytest cms-api/tests/integration/test_infrastructure.py -v`
  Expected: FAIL.
- [ ] **Step 3: Implementar adaptadores SQLAlchemy, seguridad, media storage (local + S3-ready), snapshot exporter y bootstrap seed**
  Asegurar compatibilidad dual SQLite / PostgreSQL vía `CMS_DATABASE_URL`, validación de magic bytes / extensión / tamaño en `media_storage.py` y almacenamiento S3 opcional desacoplado vía `CMS_MEDIA_BACKEND=s3`.
- [ ] **Step 4: Ejecutar pruebas de infraestructura**
  Run: `cms-api/.venv/bin/pytest cms-api/tests/integration/test_infrastructure.py -v`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add cms-api/src/infrastructure/ cms-api/tests/integration/test_infrastructure.py && git commit -m "feat(cms-api): implement SQLAlchemy, JWT security, media storage and seed adapters"`

---

### Task 8: Capa `entrypoints/http/` (FastAPI REST, DTOs, RFC 9457, `/media` estático) y pruebas API E2E

**Files:**
- Create: `cms-api/src/entrypoints/__init__.py`, `cms-api/src/entrypoints/http/__init__.py`, `cms-api/src/entrypoints/http/schemas.py`, `cms-api/src/entrypoints/http/errors.py`, `cms-api/src/entrypoints/http/dependencies.py`, `cms-api/src/entrypoints/http/routers/public_router.py`, `cms-api/src/entrypoints/http/routers/auth_router.py`, `cms-api/src/entrypoints/http/routers/admin_router.py`, `cms-api/src/main.py`
- Test: `cms-api/tests/integration/test_api.py`

**Interfaces:**
- Consumes: `infrastructure` + `application.use_cases`.
- Produces: `create_app(settings: CmsSettings | None = None) -> FastAPI` y todos los endpoints `/api/v1/health`, `/api/v1/auth/*`, `/api/v1/portfolio`, `/api/v1/posts*`, `/api/v1/projects/{slug}`, `/api/v1/events/{slug}`, `/api/v1/telemetry/collect`, `/api/v1/admin/posts*`, `/api/v1/admin/landing*`, `/api/v1/admin/media*`, `/api/v1/admin/metrics*`, `/api/v1/admin/snapshot/sync`.

- [ ] **Step 1: Escribir pruebas de integración HTTP sobre `TestClient`**
  Crear `cms-api/tests/integration/test_api.py` probando: `GET /api/v1/health`; `POST /api/v1/auth/register` devolviendo `403` RFC 9457; `POST /api/v1/auth/login` + `GET /api/v1/auth/me`; rechazo `401` sin Bearer JWT en `/api/v1/admin/*`; flujo crear borrador -> publicar -> consultar en `/api/v1/posts/{slug}`; CRUD + reordenamiento en `/api/v1/admin/landing/{section}` reflejado en `/api/v1/portfolio`; subida real multipart de PNG en `/api/v1/admin/media` + descarga vía `/media/...` + rechazo `415`/`413` de archivo inválido o > 5 MB; ingesta en `/api/v1/telemetry/collect` reflejada en `/api/v1/admin/metrics` y `/api/v1/admin/metrics/export.csv`.
- [ ] **Step 2: Ejecutar prueba y verificar fallo**
  Run: `cms-api/.venv/bin/pytest cms-api/tests/integration/test_api.py -v`
  Expected: FAIL.
- [ ] **Step 3: Implementar DTOs Pydantic v2, manejadores RFC 9457, routers y composition root `main.py`**
  Cablear inyección de dependencias desde `app.state`, configurar CORS por `CMS_CORS_ORIGINS`, montar `/media` en modo local y asegurar respuestas `application/problem+json` ante cualquier error de dominio o validación.
- [ ] **Step 4: Ejecutar toda la suite `pytest`**
  Run: `cms-api/.venv/bin/pytest cms-api/tests -v`
  Expected: PASS en todas las pruebas unitarias y de integración.
- [ ] **Step 5: Commit**
  `git add cms-api/src/entrypoints/ cms-api/src/main.py cms-api/tests/integration/test_api.py && git commit -m "feat(cms-api): expose hexagonal FastAPI REST endpoints with RFC 9457 and media serving"`

---

## Fase 3 — `cms-studio`: Studio CMS Original en Temática Galaxia

### Task 9: Scaffold `cms-studio/`, diseño Galaxia, capas `domain/application/infrastructure` y LoginView

**Files:**
- Create: `cms-studio/package.json`, `cms-studio/vite.config.ts`, `cms-studio/tsconfig.json`, `cms-studio/.env.example`, `cms-studio/index.html`, `cms-studio/src/main.tsx`, `cms-studio/src/domain/models.ts`, `cms-studio/src/domain/validators.ts`, `cms-studio/src/application/ports.ts`, `cms-studio/src/infrastructure/httpCmsClient.ts`, `cms-studio/src/infrastructure/sessionStorage.ts`, `cms-studio/src/presentation/styles/galaxy.css`, `cms-studio/src/presentation/components/StudioShell.tsx`, `cms-studio/src/presentation/views/LoginView.tsx`, `cms-studio/src/App.tsx`
- Test: `cms-studio/tests/validators.test.mjs` (o script de prueba TS/Node)

**Interfaces:**
- Produces: modelos Tipados TS sincronizados con contratos de `cms-api`, `CmsGatewayPort`, `HttpCmsGateway` (inyectando `Authorization: Bearer <token>` y manejando `401` expirado), `StudioShell` con tema galaxia (`#080711`, `#91f1ef`, `#a78bfa`, `#f2a2ce`, `Manrope` + `DM Mono`) y `LoginView`.

- [ ] **Step 1: Inicializar `cms-studio/` e instalar dependencias React 19 + TS + Vite**
  Crear `package.json`, `vite.config.ts`, `tsconfig.json`, `.env.example` (`VITE_CMS_API_BASE=http://localhost:8080`, `VITE_PORTFOLIO_URL=http://localhost:5500`) y correr `npm install` en `cms-studio/`.
- [ ] **Step 2: Escribir pruebas unitarias para validadores de dominio cliente (`slugify`, validación de uploads/posts)**
  Crear `cms-studio/tests/validators.test.mjs` probando generación de slugs, cálculo de tiempo de lectura y validación previa de archivos de imagen.
- [ ] **Step 3: Ejecutar prueba y verificar fallo**
  Run: `node --test cms-studio/tests/validators.test.mjs`
  Expected: FAIL.
- [ ] **Step 4: Implementar `domain/`, `application/ports.ts`, `infrastructure/httpCmsClient.ts`, `galaxy.css`, `StudioShell.tsx` y `LoginView.tsx`**
  Diseñar la interfaz propia de **Emmanuel Studio** (sidebar orbital, fondo sutil estelar CSS, badges de estado conectados a `cms-api`, formulario de login protegido).
- [ ] **Step 5: Verificar pruebas y compilación inicial**
  Run: `node --test cms-studio/tests/validators.test.mjs && npm --prefix cms-studio run build`
  Expected: PASS y build limpio sin errores TypeScript.
- [ ] **Step 6: Commit**
  `git add cms-studio/ && git commit -m "feat(cms-studio): scaffold original Galaxy CMS Studio with hexagonal client and login"`

---

### Task 10: Página de Métricas del CMS (`MetricsView.tsx` + Gráficas SVG + Export CSV)

**Files:**
- Create: `cms-studio/src/presentation/hooks/useMetricsStudio.ts`, `cms-studio/src/presentation/components/MetricsCharts.tsx`, `cms-studio/src/presentation/views/MetricsView.tsx`
- Modify: `cms-studio/src/App.tsx`
- Test: `cms-studio/tests/metrics-format.test.mjs`

**Interfaces:**
- Consumes: `CmsGatewayPort.getMetrics(period, scope)` y `exportMetricsCsv(period, scope)`.
- Produces: `MetricsView` con KPIs (vistas totales, visitantes únicos, permanencia promedio, tasa de rebote), selector de periodo (`1d|7d|14d|30d|90d|1y`), alcance (`all|blog|project|event|landing`), gráfica SVG de tendencia temporal, barras por tipo de contenido, tabla ranking y descarga CSV.

- [ ] **Step 1: Escribir pruebas para helpers de transformación de series y formato de métricas**
  Crear `cms-studio/tests/metrics-format.test.mjs` probando escalado SVG de series vacías y con datos, formato de duración (`mm:ss`) y tasa de rebote.
- [ ] **Step 2: Ejecutar prueba para confirmar fallo**
  Run: `node --test cms-studio/tests/metrics-format.test.mjs`
  Expected: FAIL.
- [ ] **Step 3: Implementar `MetricsCharts.tsx`, `useMetricsStudio.ts` y `MetricsView.tsx` conectados a `cms-api`**
  Conectar vista al shell y verificar build TypeScript + Vite.
- [ ] **Step 4: Verificar pruebas y build**
  Run: `node --test cms-studio/tests/metrics-format.test.mjs && npm --prefix cms-studio run build`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add cms-studio/ && git commit -m "feat(cms-studio): add CMS metrics dashboard with SVG analytics charts and CSV export"`

---

### Task 11: Editor de Posts y Borradores (`PostsStudioView.tsx`) con subida real de imágenes y vista previa Galaxia

**Files:**
- Create: `cms-studio/src/presentation/components/MediaUploader.tsx`, `cms-studio/src/presentation/components/BlockEditor.tsx`, `cms-studio/src/presentation/components/PostPreviewPane.tsx`, `cms-studio/src/presentation/hooks/usePostEditor.ts`, `cms-studio/src/presentation/views/PostsStudioView.tsx`
- Modify: `cms-studio/src/App.tsx`
- Test: `cms-studio/tests/post-serialization.test.mjs`

**Interfaces:**
- Consumes: `CmsGatewayPort` (`listAdminPosts`, `savePost`, `transitionPostStatus`, `deletePost`, `uploadMedia`).
- Produces: `MediaUploader` (reutilizable también en Task 12), flujo completo de borradores/revisión/publicación/archivo, editor de bloques (`paragraph`, `h2`, `h3`, `code`, `callout`, `list`, `quote`, `image`, `divider`), importación Markdown y vista previa idéntica al tema del Dev Blog.

- [ ] **Step 1: Escribir pruebas para conversión/validación de bloques y payloads de borrador/publicación**
  Crear `cms-studio/tests/post-serialization.test.mjs` verificando mapeo limpio de bloques <-> DTO API y reglas de validación antes de publicar.
- [ ] **Step 2: Ejecutar prueba y verificar fallo**
  Run: `node --test cms-studio/tests/post-serialization.test.mjs`
  Expected: FAIL.
- [ ] **Step 3: Implementar `MediaUploader.tsx`, `BlockEditor.tsx`, `PostPreviewPane.tsx`, `usePostEditor.ts` y `PostsStudioView.tsx`**
  Conectar listado lateral filtrable por estado, creación de nuevo borrador, subida real de portada e imágenes de bloque vía `POST /api/v1/admin/media`, y acciones Guardar Borrador / Enviar a Revisión / Publicar / Eliminar.
- [ ] **Step 4: Verificar pruebas y build**
  Run: `node --test cms-studio/tests/post-serialization.test.mjs && npm --prefix cms-studio run build`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add cms-studio/ && git commit -m "feat(cms-studio): add posts and drafts studio with block editor, live preview and media uploads"`

---

### Task 12: Gestor de Secciones de la Landing (`LandingManagerView.tsx`), Documentación y Verificación E2E

**Files:**
- Create: `cms-studio/src/presentation/hooks/useLandingManager.ts`, `cms-studio/src/presentation/views/LandingManagerView.tsx`
- Modify: `cms-studio/src/App.tsx`, `README.md`
- Test: verificación integral de `cms-api`, `cms-studio`, pruebas frontend y prueba E2E real con servidores activos

**Interfaces:**
- Consumes: `CmsGatewayPort` (`getAdminLanding`, `updateProfile`, `upsertSectionItem`, `deleteSectionItem`, `reorderSectionItems`, `uploadMedia`, `syncSnapshots`).
- Produces: gestor con pestañas para **Perfil & Manifiesto**, **Lenguajes / Skills**, **Proyectos**, **Eventos** y **Certificaciones**, con subida real de iconos/imágenes, reordenamiento, visibilidad y sincronización opcional de snapshots JSON.

- [ ] **Step 1: Implementar `useLandingManager.ts` y `LandingManagerView.tsx`**
  Permitir añadir/editar/ocultar/reordenar/eliminar elementos de cada sección de la landing (incluyendo múltiples enlaces de repo y `art_theme` en proyectos, insignias en eventos e iconos subidos en lenguajes) más botón de sincronización `POST /api/v1/admin/snapshot/sync`.
- [ ] **Step 2: Actualizar `README.md` con guía de arranque local y despliegue AWS SaaS**
  Documentar arranque de `cms-api` (`:8080`), `cms-studio` (`:5173`), portafolio estático (`:5500`/`:8002`), variables de entorno para AWS RDS/S3/CORS y comando para ejecutar todas las suites de prueba.
- [ ] **Step 3: Ejecutar todas las suites automatizadas tras la última edición**
  - `cms-api/.venv/bin/pytest cms-api/tests -v`
  - `node --test tests/frontend/*.test.mjs`
  - `node --test cms-studio/tests/*.test.mjs`
  - `npm --prefix cms-studio run build`
  Expected: 100% PASS sin skips ni fallos.
- [ ] **Step 4: Verificación end-to-end en entorno vivo**
  Levantar `cms-api` (`:8080`), servidor estático para la raíz (`:8002`) y `cms-studio` (`:5173`) en segundo plano temporal, y verificar en navegador/HTTP real:
  1. `index.html`, los 12 `projects/*.html` (incl. `naskob.html`), 3 `events/*.html` (incl. `nasa-space-apps-2026.html`) y `blog/index.html` cargan sin errores de consola ni tarjetas ocultas en `opacity: 0`.
  2. Login en `cms-studio`, subida real de imagen vía `/api/v1/admin/media`, creación y publicación de un post nuevo en el Blog Dev, y alta de un nuevo lenguaje/proyecto/evento reflejado al recargar `index.html` y `blog/index.html`.
  3. Navegación en el blog disparando `/api/v1/telemetry/collect` y reflejo de métricas reales en `MetricsView` + descarga CSV.
- [ ] **Step 5: Commit final**
  `git add cms-studio/ README.md && git commit -m "feat(cms-studio): add landing sections manager and complete E2E verification"`
