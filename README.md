# Emmanuel Urbina Guerrero — Immersive Portfolio, Dev Blog & Galaxy CMS Studio

Plataforma web unificada en temática galaxia compuesta por tres capas acopladas por contratos REST/JSON:

1. **Portafolio & Dev Blog (`/`)** — Landing espacial interactiva (Three.js + GSAP/ScrollTrigger), 7 lenguajes (incluyendo **Kotlin**), **12 proyectos** (incluyendo **NasKob · Rotación Resiliente**), **3 eventos** (incluyendo **NASA Space Apps Challenge 2026 · Mención Honorífica**), **8 certificaciones** y un **Dev Blog** (`/blog/`) con hidratación desde `cms-api` y fallback automático a `data/*.json`.
2. **Backend CMS (`cms-api/`)** — API REST en **FastAPI** bajo Arquitectura Hexagonal (`domain` / `application` / `infrastructure` / `entrypoints`), autenticación JWT (PBKDF2-HMAC-SHA256 + PyJWT), subida real de imágenes (`LocalMediaStorageAdapter` + `S3MediaStorageAdapter` para AWS), telemetría de primera parte, exportación CSV protegida contra fórmulas, respuestas RFC 9457 (`application/problem+json`) y seed idempotente.
3. **CMS Studio (`cms-studio/`)** — SPA original **React 19 + TypeScript + Vite** en temática galaxia con autenticación JWT, dashboard de **Métricas** (gráficas SVG + CSV), **Editor de Blog y Borradores** por bloques + Markdown + vista previa y subida real de imágenes, y **Landing Manager** para administrar Perfil, Skills, Proyectos, Eventos y Certificaciones.

---

## Arranque Local

### 1. Backend CMS (`cms-api` en `http://127.0.0.1:8080`)

```bash
cd cms-api
cp .env.example .env
# Ajusta CMS_ADMIN_EMAIL, CMS_ADMIN_PASSWORD y CMS_JWT_SECRET antes de producción
.venv/bin/uvicorn src.main:app --app-dir . --host 127.0.0.1 --port 8080 --reload
```

Si ejecutas desde la raíz del repositorio:

```bash
PYTHONPATH=cms-api/src cms-api/.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8080
```

En el arranque inicial se crean las tablas en SQLite (`cms.db`) y se ejecuta el seed idempotente con tu usuario admin, los datos base de `data/portfolio.json` y los 3 artículos iniciales de `data/blog-posts.json`.

### 2. CMS Studio (`cms-studio` en `http://localhost:5173`)

```bash
cd cms-studio
cp .env.example .env
npm install
npm run dev
```

### 3. Portafolio y Dev Blog (`http://127.0.0.1:5500` o `:8002`)

Sirve la raíz del repositorio con cualquier servidor estático (Live Server / Five Server en `:5500`, o Python):

```bash
python3 -m http.server 8002
```

> Nota: `js/cms-config.js` apunta automáticamente a `http://127.0.0.1:8080` en hosts locales (`localhost` / `127.0.0.1`). En producción puedes definir `<meta name="cms-api-base" content="https://api.tu-dominio.com">` en el `<head>`.

---

## Despliegue AWS SaaS

Configura las variables de entorno de `cms-api`:

| Variable | Uso en AWS |
|---|---|
| `CMS_DATABASE_URL` | `postgresql+psycopg://<user>:<pass>@<rds-host>:5432/<db>` (instala `cms-api/requirements-postgres.txt`) |
| `CMS_JWT_SECRET` | Secreto aleatorio de 32+ caracteres |
| `CMS_ALLOW_REGISTRATION` | Mantener en `false` para uso personal; activar en `true` si habilitas registro SaaS |
| `CMS_MEDIA_BACKEND` | `s3` (en lugar de `local`) |
| `CMS_S3_BUCKET` / `CMS_S3_REGION` / `CMS_S3_PUBLIC_BASE_URL` | Bucket S3 y distribución CloudFront para archivos subidos |
| `CMS_CORS_ORIGINS` | Orígenes exactos separados por coma (ej. `https://tu-portafolio.com,https://studio.tu-portafolio.com`) |
| `CMS_TELEMETRY_SALT` | Salt secreto para anonimizar visitantes |

Para el frontend estático (`index.html`, `blog/`, `projects/`, `events/`, `js/`, `data/`, `img/`) y el bundle compilado `cms-studio/dist/`, despliega ambos en S3 + CloudFront o Amplify apuntando `VITE_CMS_API_BASE` a tu dominio del API en ECS/EC2/App Runner.

---

## Personalización de fotografía NASA Space Apps 2026

El evento **NASA Space Apps Challenge 2026** muestra actualmente un arte cósmico CSS placeholder tanto en `index.html` como en `events/nasa-space-apps-2026.html`. Busca el comentario HTML:

```html
<!-- FOTO PERSONALIZADA NASA SPACE APPS: ... -->
```

y reemplaza el bloque indicado cuando desees insertar tu fotografía oficial (o actualízala directamente desde **CMS Studio → Landing Manager → Eventos** subiendo la imagen al backend).

---

## Suites de Pruebas y Build

```bash
# Backend FastAPI (44 pruebas unitarias + integración)
cms-api/.venv/bin/pytest cms-api/tests -v

# Frontend Portafolio + Dev Blog (Node test runner)
node --test tests/frontend/*.test.mjs

# CMS Studio (validadores + serialización + formato de métricas)
node --test cms-studio/tests/*.test.mjs

# Build de producción CMS Studio (TypeScript strict + Vite)
npm --prefix cms-studio run build
```
