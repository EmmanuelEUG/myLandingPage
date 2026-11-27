# Diseño Técnico: Portafolio Inmersivo, Blog Dev y CMS Hexagonal (AWS SaaS-Ready)

**Fecha:** 2026-11-27  
**Autor:** Emmanuel Urbina Guerrero + Antigravity (Arquitectura Senior)  
**Estado:** Listo para aprobación del usuario

---

## 1. Intención y Propósito

Evolucionar el portafolio personal de Emmanuel Urbina Guerrero (`myLandingPage`) hacia una plataforma completa lista para despliegue en **AWS** como arquitectura SaaS modular, compuesta por tres piezas coherentes bajo una misma identidad visual espacial/editorial:

1. **Portafolio + Vistas Unificadas + Blog Dev (`/` + `projects/` + `events/` + `blog/`):** Mostrar la trayectoria actualizada —sumando **Kotlin**, los **12 proyectos** completos, la participación con **Mención Honorífica en el NASA Space Apps Challenge 2026** y el proyecto **NasKob** (`naskob-frontend` + `naskov-api`)—, unificar todas las subvistas con el mismo CSS/JS espacial que la página principal, e incorporar un **Blog Dev** dinámico con telemetría real.
2. **Backend CMS en FastAPI (`cms-api/`):** Construir el núcleo CMS en FastAPI bajo **Arquitectura Hexagonal estricta (Puertos y Adaptadores)** con autenticación/login real, subida real de archivos multimedia, gestión CRUD de artículos/borradores y secciones completas de la landing, persistencia dual (SQLite en desarrollo / PostgreSQL en AWS) y analítica web integrada.
3. **CMS Studio (`cms-studio/`):** Aplicación web administrativa **original** (React 19 + TypeScript + Vite) diseñada con la **misma temática galaxia/editorial del portafolio** —sin copiar código, estilos ni marcas de los repos de referencia en `cms/`— con login protegido, panel de métricas en vivo, editor modular de posts/borradores y gestor completo de todas las secciones de la landing.

---

## 2. Objetivos, No-Objetivos y Anti-Objetivos

### Objetivos
- **Higiene del repositorio:** Restaurar los archivos del portafolio desde `myLandingPage-main/` a la raíz de `/home/emma/Proyectos/immersive-portfolio/`, corregir las rutas `../` rotas y enlaces muertos, manteniendo `cms/` intacto como referencia fuera del código productivo.
- **Actualización completa del Portafolio:**
  - Sumar **Kotlin** a `#expertise` con ícono SVG propio (`img/logo-kotlin.svg`) y actualizar métricas (`07` tecnologías, `12` proyectos).
  - Exponer los **12 proyectos** (11 existentes + **NasKob · Rotación Resiliente**) y las **8 certificaciones reales** del historial previo más el enlace verificado a Google Drive (`https://drive.google.com/drive/folders/15ldiQJsAP71DhlpqLGA1FNK6AiKXH-TG?usp=sharing`).
  - Agregar **NASA Space Apps Challenge 2026 — Sede Chiapas (Mención Honorífica)** (`events/nasa-space-apps-2026.html`) con arte espacial propio y bloque HTML comentado listo para sustituir por una foto real en el futuro, más **NasKob** (`projects/naskob.html`) con su logo oficial (`img/logo-naskob.png`, tomado del repo local de NasKob) y documentación precisa de `naskob-frontend` + `naskov-api`.
- **Unificación CSS y JS en todas las subvistas:** Todas las páginas en `projects/` (12) y `events/` (3), más `projects/view.html`, `events/view.html`, `blog/index.html` y `blog/post.html`, compartirán el mismo `style.css` y `script.js` (WebGL galaxia, grain, cursor glow, barra de progreso, `.topbar`, `.footer` y GSAP/ScrollTrigger).
- **Blog Dev dinámico listo para AWS:** `blog/index.html` y `blog/post.html?slug=...` conectados en vivo a `cms-api` mediante `js/cms-client.js`, con respaldo automático a `data/blog-posts.json` / `blog/posts/*.md` si el backend no responde.
- **Backend `cms-api` Hexagonal listo para AWS:**
  - Separación estricta `domain / application / infrastructure / entrypoints`.
  - **Login y cuentas (`users`):** Autenticación JWT Bearer con contraseñas cifradas (PBKDF2-HMAC-SHA256) y control de acceso por rol/alcance pensado para evolución SaaS.
  - **Subida real de archivos (`POST /api/v1/admin/media`):** Puerto `MediaStoragePort` con adaptador local en disco (sirviendo `/media/{filename}`) y configuración lista para cambiar a AWS S3 (`CMS_MEDIA_BACKEND=local|s3`).
  - **Base de datos portable:** SQLAlchemy 2.0 compatible con SQLite en desarrollo local y PostgreSQL (`CMS_DATABASE_URL`) para despliegue en AWS RDS.
  - **Telemetría real en producción:** Baliza ligera `js/telemetry.js` que reporta vistas, visitantes únicos anonimizados, tiempo de permanencia (`dwell_time_sec`) y rebotes hacia `POST /api/v1/telemetry/collect`.
- **Frontend `cms-studio/`:** Estudio CMS original en React + TypeScript + Vite con temática galaxia, pantalla de Login, Dashboard de Métricas, Editor de Posts/Borradores y Gestor de Secciones de Landing.

### No-Objetivos
- **No copiar código ni contratos wire-level de los repos de referencia en `cms/`:** Ni `cms-view-main`, ni `metrics-navigation-main.zip`, ni `static-sites-generator-main.zip` se copian; no se forzará paridad con esquemas ajenos (`LoteEventos`, `ad_impressions`, `frozen_template`).
- **No abrir registro público sin control en producción:** Aunque el modelo contempla `users` y despliegue tipo SaaS en AWS, el autorregistro público permanecerá desactivado por defecto (`CMS_ALLOW_REGISTRATION=false`) para impedir que visitantes externos creen cuentas administrativas sobre el portafolio.

### Anti-Objetivos
- **Dependencia total del backend para primer render:** Si `cms-api` tarda o falla, `index.html` y las vistas estáticas existentes nunca deben quedar en blanco; mantendrán HTML inicial + fallback `data/*.json`.
- **Contaminación del dominio:** `cms-api/src/domain/` tendrá **cero** imports de FastAPI, Pydantic, SQLAlchemy, Boto3 o sistema de archivos.
- **Exposición insegura de archivos subidos:** Nunca aceptar uploads sin validar extensión, MIME type, tamaño máximo ni sanitizar el nombre de archivo.

---

## 3. Restricciones y Contexto Verificado

- **Entorno de desarrollo:** Python `3.14.8`, Node `v26.11.1`, npm `12.2.1` en Linux. Las dependencias Python se verificarán contra Python 3.14 (priorizando librerías puras o con wheels nativos estables y hashing PBKDF2-HMAC-SHA256 de librería estándar + `PyJWT`).
- **Despliegue objetivo en AWS:**
  - El frontend estático (portafolio + blog) lee su URL de API en tiempo de ejecución desde `js/cms-config.js` (o `<meta name="cms-api-base">`), usando `http://localhost:8080` solo cuando corre en `localhost`/`127.0.0.1` y la URL pública configurada cuando corre en producción.
  - `cms-api` expone CORS configurable (`CMS_CORS_ORIGINS`), healthcheck `GET /api/v1/health`, persistencia vía `CMS_DATABASE_URL` (PostgreSQL en AWS / SQLite en local) y almacenamiento multimedia configurable (`CMS_MEDIA_BACKEND`).
- **Las 8 certificaciones reales recuperadas del historial previo del usuario:**
  1. `Operating Systems Support` — Cisco Networking Academy (`2026`)
  2. `Operating Systems Basics` — Cisco Networking Academy (`2026`)
  3. `AWS Academy Graduate – Cloud Foundations` — Amazon Web Services (`2025`)
  4. `Certificate of Participation – Qiskit Fall Fest` — IBM (`2025`)
  5. `Python` — Santander Open Academy (`2025`)
  6. `Networking Basics` — Cisco Networking Academy (`2025`)
  7. `Reglas de la IA: cómo usarla sin correr riesgos legales` — Santander Open Academy (`2025`)
  8. `Introduction to Computer Vision with TensorFlow` — Microsoft Learn Student Ambassador (`2024`)
- **Carpeta `cms/`:** Se mantiene intacta en disco y excluida del control de versiones en `.gitignore` para no mezclar material de referencia.

---

## 4. Enfoques Elegidos

1. **Portafolio + Blog Dev (Enfoque A — Híbrido conectado a FastAPI con fallback local):**
   - `index.html`, los 12 `projects/*.html` y los 3 `events/*.html` mantienen su HTML semántico para primer render inmediato y SEO, mientras `js/landing-hydrate.js` **reemplaza declarativamente** las secciones dinámicas (`#manifiesto`, `#expertise`, `#trabajo`, `#trayectoria`, `#credenciales`, `#blog`) cuando `cms-api` (o `data/portfolio.json`) responde, permitiendo que altas, ediciones, reordenamientos y cambios de visibilidad desde `cms-studio` se reflejen de inmediato.
   - `blog/index.html`, `blog/post.html?slug=...`, `projects/view.html?slug=...` y `events/view.html?slug=...` se alimentan desde `js/cms-client.js`.
2. **CMS Studio UI (`cms-studio/` original en React 19 + TS + Vite con temática Galaxia):**
   - Frontend desacoplado con arquitectura Hexagonal/MVVM propia (`domain / application / infrastructure / presentation`), login real contra `cms-api`, sin reutilizar marcas ni código de `cms-view-main`.
3. **Backend (`cms-api/` en FastAPI con Arquitectura Hexagonal estricta):**
   - Puertos explícitos para repositorios de contenido/usuarios/telemetría, seguridad JWT, almacenamiento multimedia (`LocalMediaStorageAdapter` / S3-ready) y exportación opcional de snapshots JSON.

---

## 5. Arquitectura Detallada

### 5.1 Estructura de Directorios

```text
immersive-portfolio/
├── index.html                  # Landing principal (hidrata desde cms-api con fallback HTML/JSON)
├── style.css                   # Sistema visual galaxia + estilos compartidos de subvistas/blog
├── script.js                   # WebGL galaxia, cursor glow, scroll progress, GSAP + hook refresh
├── js/
│   ├── cms-config.js           # Resolución runtime de CMS_API_BASE (prod AWS vs localhost)
│   ├── cms-client.js           # Cliente HTTP hacia cms-api con fallback automático a data/*.json
│   ├── blog-renderer.js        # Renderizador seguro de bloques y Markdown + TOC + code highlight
│   ├── blog-page.js            # Controlador de blog/index.html y blog/post.html
│   ├── detail-page.js          # Hidratación y vista dinámica para projects/view.html y events/view.html
│   ├── landing-hydrate.js      # Reemplazo declarativo de secciones desde CMS + filtro de proyectos
│   └── telemetry.js            # Baliza ligera (pageview + dwell time) hacia /api/v1/telemetry/collect
├── data/
│   ├── portfolio.json          # Snapshot JSON fallback (perfil, 7 skills, 12 proyectos, 3 eventos, 8 certs)
│   └── blog-posts.json         # Snapshot JSON fallback de artículos iniciales del Dev Blog
├── img/                        # Assets originales + logo-kotlin.svg + logo-naskob.png
├── projects/                   # 12 HTML unificados (incluye naskob.html) + view.html dinámico
├── events/                     # 3 HTML unificados (incluye nasa-space-apps-2026.html) + view.html dinámico
├── blog/
│   ├── index.html              # Listado de artículos del Dev Blog con búsqueda y filtros
│   ├── post.html               # Vista de lectura de post (?slug=...) con TOC y telemetría
│   └── posts/                  # Respaldos .md iniciales
├── cms-api/                    # Backend FastAPI Hexagonal (puerto 8080)
│   ├── src/
│   │   ├── domain/             # Entidades puras, Value Objects, excepciones y reglas de negocio
│   │   ├── application/        # Puertos (Protocol/ABC) y Casos de Uso
│   │   ├── infrastructure/     # SQLAlchemy (SQLite/PostgreSQL), MediaStorage, JWT/PBKDF2, Seed
│   │   └── entrypoints/        # FastAPI app, Routers REST, DTOs Pydantic v2, RFC 9457
│   ├── tests/                  # Pruebas unitarias de dominio y pruebas de integración API
│   ├── requirements.txt
│   └── .env.example
├── cms-studio/                 # App React 19 + TS + Vite temática Galaxia (puerto 5173)
│   ├── src/
│   │   ├── domain/             # Modelos y validaciones de cliente
│   │   ├── application/        # Puertos y casos de uso
│   │   ├── infrastructure/     # Adaptadores HTTP REST hacia cms-api y sesión JWT
│   │   └── presentation/       # Login, Shell Galaxia, MetricsView, PostsEditorView, LandingManagerView
│   ├── package.json
│   └── .env.example
├── docs/superpowers/specs/
└── cms/                        # Carpeta de referencia (ignorada en .gitignore, sin modificar)
```

---

### 5.2 Fase 1 — Portafolio, Vistas Unificadas y Dev Blog

#### A. Landing (`index.html`), Hidratación y Animaciones
- **Topbar unificada:** `EU · EMMANUEL.` + enlaces `Enfoque`, `Trabajo`, `Trayectoria`, `Blog` (`blog/index.html`) + `Hablemos ↗`.
- **Sección `02 — Lenguajes (`#expertise`):** Incluye **Java, Python, Kotlin (`img/logo-kotlin.svg`), C, C#, JavaScript, C++** en grid adaptable a 7+ tarjetas dinámicas.
- **Sección `03 — Trabajo (`#trabajo`):** Destaca **NasKob · Rotación Resiliente** junto a los proyectos principales y ofrece filtrado/expansión interactiva para consultar los **12 proyectos** sin enlaces rotos. Cada proyecto conserva su campo `art_theme` (`naskob`, `elevator`, `sam`, `task`, `data`, `route`, `wallpaper`, `cosmic`) para que el reemplazo declarativo en `landing-hydrate.js` mantenga intacto el arte CSS/SVG de cada tarjeta (y permita portadas subidas desde el CMS si se configura `cover_image`).
- **Sección `04 — Trayectoria (`#trayectoria`):** Incluye **NASA Space Apps Challenge 2026** (`CHIAPAS · 2026 · Mención Honorífica`), **Qiskit Fall Fest 2025** y **ANIEI Hackathon 2024**. En la tarjeta e interior de `events/nasa-space-apps-2026.html` se usa arte espacial CSS/SVG por defecto acompañado de un comentario HTML explícito (`<!-- FOTO PERSONALIZADA NASA SPACE APPS: ... -->`) para reemplazarlo cuando haya fotografía.
- **Sección `05 — Credenciales (`#credenciales`):** Muestra las **8 certificaciones reales** (con opción limpia para expandir/ver todas si se desea mantener compacta la vista inicial) y enlace `Ver carpeta de certificados ↗` a Google Drive.
- **Sección `06 — Dev Blog (`#blog`):** Muestra los 3 posts publicados más recientes con acceso directo a `blog/index.html` y `blog/post.html?slug=...`.
- **Sección `07 — Contacto (`#contacto`):** Mantiene diseño orbital; `.side-index` actualizado a `00 — 07`.
- **Sincronización con GSAP (`script.js`):** `script.js` expone `window.refreshPortfolioAnimations()` para que, tras reemplazar secciones dinámicamente desde `landing-hydrate.js` o filtrar proyectos/posts, los nuevos nodos registren ScrollTrigger correctamente sin quedarse ocultos con `opacity: 0`.

#### B. Unificación de Subvistas y Resolución de Nuevos Elementos
- **12 vistas `projects/*.html` y 3 vistas `events/*.html`:** Todas adoptan el layout espacial compartido (`<canvas class="universe">`, `.grain`, `.cursor-glow`, `.topbar`, `.detail-hero`, `.detail-body`, `.footer`, `../style.css`, `../script.js`, `../js/telemetry.js`).
- **`projects/naskob.html`:** Documenta el proyecto ganador de **Mención Honorífica** en el NASA Space Apps Challenge 2026 (*"Desplazamiento de campo: adaptando granjas con datos de la NASA"*): logo `img/logo-naskob.png`, enlaces a `https://github.com/EmmanuelEUG/naskob-frontend.git` y `https://github.com/EmmanuelEUG/naskov-api.git`, arquitectura PWA offline-first (React 19, TypeScript, Vite, Tailwind, MapLibre/Leaflet, Turf.js) y API FastAPI (PostgreSQL/SQLAlchemy, Alembic, RFC 9457, NASA POWER & GPM IMERG 2001–2025, motor multicriterio + Monte Carlo $B=1000$, Gemini Flash Lite).
- **Resolución dinámica (`projects/view.html?slug=...` y `events/view.html?slug=...`):** Cualquier proyecto o evento nuevo creado en `cms-studio` enlaza automáticamente a su vista dinámica con la misma estética galaxia; asimismo, las páginas estáticas existentes pueden hidratar cambios de resumen/título si el registro en `cms-api` fue editado.

#### C. Dev Blog (`blog/index.html` y `blog/post.html`)
- **`blog/index.html`:** Búsqueda por texto, filtros por categoría y tags, orden cronológico, indicador de tiempo de lectura y tarjetas cósmicas.
- **`blog/post.html?slug=...`:** Renderiza bloques estructurados (`paragraph`, `h2`, `h3`, `code`, `callout`, `list`, `quote`, `image`, `divider`) o Markdown puro con sanitización HTML anti-XSS, resaltado de sintaxis, tabla de contenidos (`show_toc`), barra de progreso y envío de métricas de lectura (`telemetry.js`).

---

### 5.3 Fase 2 — `cms-api`: Backend FastAPI Hexagonal (AWS SaaS-Ready)

#### A. Estructura Hexagonal Estricta
1. **`domain/` (Cero dependencias externas):**
   - `entities.py`:
     - `User` (`id`, `email`, `username`, `display_name`, `password_hash`, `role` `admin|editor`, `tenant_id`, `is_active`, `created_at`).
     - `BlogPost` (`id`, `tenant_id`, `slug`, `title`, `excerpt`, `content_markdown`, `blocks`, `category`, `tags`, `status` `draft|review|published|archived`, `cover_image`, `author`, `reading_time_min`, `show_toc`, `seo_title`, `seo_description`, `published_at`, `created_at`, `updated_at`) con máquina de estados validada.
     - `MediaAsset` (`id`, `filename`, `original_name`, `mime_type`, `size_bytes`, `storage_key`, `public_url`, `created_at`).
     - `LandingProfile`, `SkillItem`, `ProjectItem` (incluye `art_theme`, `cover_image`, `repo_links`), `EventItem`, `CredentialItem`.
     - `TelemetryEvent`, `MetricsDashboard`.
   - `value_objects.py` & `errors.py`: `Slug`, `MetricsPeriod`, `DomainError`, `NotFoundError`, `ConflictError`, `ValidationDomainError`, `UnauthorizedError`, `ForbiddenError`.

2. **`application/` (Puertos y Casos de Uso):**
   - `ports/`:
     - `UserRepositoryPort`, `PostRepositoryPort`, `LandingRepositoryPort`, `MediaRepositoryPort`, `TelemetryRepositoryPort`.
     - `MediaStoragePort` (`save_file`, `delete_file`), `TokenServicePort`, `PasswordHasherPort`, `TelemetryHasherPort`, `SnapshotExportPort`.
   - `use_cases/`:
     - `auth.py`: `LoginUser`, `RegisterUser` (bloqueado salvo `allow_registration=True` o llamado por admin), `GetCurrentUser`.
     - `posts.py`: `ListPublicPosts`, `GetPublicPost`, `ListAdminPosts`, `CreateOrUpdatePost`, `TransitionPostStatus`, `DeletePost`.
     - `landing.py`: `GetPublicPortfolio`, `UpdateProfile`, `UpsertSectionItem`, `DeleteSectionItem`, `ReorderSectionItems`.
     - `media.py`: `UploadMediaAsset`, `ListMediaAssets`, `DeleteMediaAsset` (valida MIME/extensión permitida `png/jpg/jpeg/webp/svg/gif` y tamaño máximo configurable, p. ej. 5 MB).
     - `metrics.py`: `CollectTelemetry`, `GetMetricsDashboard`, `ExportMetricsCsv`.

3. **`infrastructure/` (Adaptadores Conducidos):**
   - `db/`: SQLAlchemy 2.0 compatible con **PostgreSQL** (`CMS_DATABASE_URL=postgresql+psycopg://...` o `asyncpg`) y **SQLite** (`sqlite:///./cms_portfolio.db`) por defecto en local, con creación de esquema e idempotencia al arranque.
   - `storage/local_media_storage.py` + `storage/s3_media_storage.py` (adaptador S3 listo para AWS mediante `CMS_MEDIA_BACKEND=s3` y `CMS_S3_BUCKET`, con `LocalMediaStorageAdapter` activo por defecto sirviendo en `/media/...`).
   - `security/`: `Pbkdf2PasswordHasher` (stdlib `hashlib.pbkdf2_hmac` + salt aleatorio), `JwtTokenService` (`HS256` con expiración configurable), `SaltedSha256TelemetryHasher`.
   - `seed/bootstrap_seed.py`: Siembra usuario administrador inicial desde variables de entorno (`CMS_ADMIN_EMAIL`, `CMS_ADMIN_PASSWORD`), datos completos del portafolio (perfil, 7 lenguajes con Kotlin, 12 proyectos con NasKob, 3 eventos con NASA Space Apps 2026, 8 certificaciones) y 3 artículos técnicos iniciales del Dev Blog.

4. **`entrypoints/http/` (Adaptadores Conductores FastAPI):**
   - `GET /api/v1/health`
   - **Auth:** `POST /api/v1/auth/login`, `POST /api/v1/auth/register` (controlado por `CMS_ALLOW_REGISTRATION`), `GET /api/v1/auth/me`
   - **Lectura Pública:** `GET /api/v1/portfolio`, `GET /api/v1/posts`, `GET /api/v1/posts/{slug}`, `GET /api/v1/projects/{slug}`, `GET /api/v1/events/{slug}`, `POST /api/v1/telemetry/collect`
   - **Admin Posts (JWT):** `GET/POST /api/v1/admin/posts`, `PUT /api/v1/admin/posts/{id}`, `PATCH /api/v1/admin/posts/{id}/status`, `DELETE /api/v1/admin/posts/{id}`
   - **Admin Landing (JWT):** `GET /api/v1/admin/landing`, `PUT /api/v1/admin/landing/profile`, `POST/PUT/DELETE /api/v1/admin/landing/{section}`, `PATCH /api/v1/admin/landing/{section}/reorder`
   - **Admin Media (JWT):** `POST /api/v1/admin/media` (`multipart/form-data`), `GET /api/v1/admin/media`, `DELETE /api/v1/admin/media/{id}`
   - **Admin Métricas & Snapshot (JWT):** `GET /api/v1/admin/metrics?period=7d&scope=all`, `GET /api/v1/admin/metrics/export.csv`, `POST /api/v1/admin/snapshot/sync`
   - Manejo global de errores **RFC 9457 (`application/problem+json`)**, CORS configurable (`CMS_CORS_ORIGINS`) y servicio estático de `/media` en modo almacenamiento local.

---

### 5.4 Fase 3 — `cms-studio/`: Studio CMS Original en Temática Galaxia

Aplicación **React 19 + TypeScript + Vite** con arquitectura interna Hexagonal/MVVM (`domain / application / infrastructure / presentation`) y diseño visual cósmico nativo:

1. **Login & Shell Galaxia (`LoginView` + `StudioShell`):**
   - Pantalla de inicio de sesión contra `POST /api/v1/auth/login` con manejo de sesión JWT y estado de expiración.
   - Navegación lateral entre **Métricas**, **Blog & Borradores** y **Landing Manager**, botón **Ver portafolio**, indicador de salud de `cms-api` y cierre de sesión.
2. **Página de Métricas (`/metrics`):**
   - Filtros de periodo (`1d`, `7d`, `14d`, `30d`, `90d`, `1y`) y alcance (`Todo`, `Dev Blog`, `Proyectos`, `Eventos`, `Landing`).
   - KPIs reales desde `/api/v1/admin/metrics`: vistas totales, visitantes únicos, tiempo promedio de permanencia y tasa de rebote.
   - Gráficas SVG personalizadas en paleta cyan/violeta/rosa (tendencia diaria + distribución por sección) y ranking por contenido con descarga directa de CSV.
3. **Editor de Posts y Borradores (`/posts`):**
   - Listado con filtro por estado (`draft`, `review`, `published`, `archived`) y buscador.
   - Editor modular por bloques (`paragraph`, `h2`, `h3`, `code`, `callout`, `list`, `quote`, `image`, `divider`) + importación Markdown + vista previa en vivo con la misma tipografía y estilo de `blog/post.html`.
   - Subida real de portada e imágenes de bloque (`POST /api/v1/admin/media`) con previsualización inmediata y soporte adicional de URL.
   - Inspector de publicación (`slug`, `category`, `tags`, `seo_title`, `seo_description`, `show_toc`), guardado de borrador, cambio a revisión y publicación inmediata en `cms-api`.
4. **Gestor de Secciones de la Landing (`/landing`):**
   - Pestañas para **Perfil & Manifiesto**, **Lenguajes / Skills**, **Proyectos**, **Eventos** y **Certificaciones**.
   - Permite añadir nuevos elementos, editar existentes, reordenar posición, alternar visibilidad (`visible`) y subir imágenes/íconos reales vía `POST /api/v1/admin/media`.

---

## 6. Decisiones Arquitectónicas Asumidas para tu Revisión

Durante la consolidación de este diseño tomé estas decisiones concretas para dejar todo listo sin ambigüedades:
1. **Reemplazo declarativo en la landing (`landing-hydrate.js`):** Al cargar `cms-api` (o `data/portfolio.json`), la landing renderiza las secciones desde los datos del CMS manteniendo el HTML inicial como primer render/fallback; los proyectos base preservan su `art_theme` para conservar exactamente su arte CSS/SVG actual, y `script.js` expone `window.refreshPortfolioAnimations()` para re-vincular ScrollTrigger.
2. **Vistas dinámicas complementarias (`projects/view.html` y `events/view.html`):** Los 12 proyectos y 3 eventos existentes conservan sus URLs estáticas propias (`projects/naskob.html`, etc.), mientras cualquier proyecto o evento nuevo creado en `cms-studio` se abre automáticamente en `view.html?slug=...`.
3. **Seguridad SaaS por defecto en `cms-api`:** El modelo incluye tabla `users` con `tenant_id` y roles para crecer hacia SaaS en AWS, pero `CMS_ALLOW_REGISTRATION` arranca en `false` por defecto para evitar registros públicos no autorizados sobre tu portafolio personal.
4. **Compatibilidad de puertos y almacenamiento multimedia:** Desarrollo local con `cms-api` en `:8080`, `cms-studio` en `:5173` y portafolio en `:5500`/`:8002`; puerto `MediaStoragePort` implementado con adaptador local (`/media/`) por defecto y adaptador S3 desacoplado listo para activar por variable de entorno en AWS.
5. **Respaldo de los repos de referencia:** `cms/` permanece intacto en disco y excluido en `.gitignore`.

---

## 7. Alcance Delegado al Plan de Implementación

- Verificación exacta de paquetes compatibles con Python `3.14.8` (`fastapi`, `sqlalchemy`, `pydantic`, `uvicorn`, `pytest`, `httpx`, `pyjwt`, `python-multipart`, driver PostgreSQL opcional) y dependencias npm en `cms-studio`.
- Implementación detallada de migraciones/tablas SQLAlchemy, suite de pruebas unitarias e integración (`pytest`) y verificación E2E en navegador de los flujos completos (Landing -> Blog -> Login Studio -> Crear/Subir imagen/Publicar -> Reflejo en vivo y Métricas).
