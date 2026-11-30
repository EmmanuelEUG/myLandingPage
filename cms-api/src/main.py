"""CMS API composition root — lifespan, serverless fallback init, CORS, routers, /media."""
from __future__ import annotations

from contextlib import asynccontextmanager
import os
from pathlib import Path
import threading

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from entrypoints.http.errors import register_exception_handlers
from entrypoints.http.routers.admin_router import admin_router
from entrypoints.http.routers.auth_router import auth_router
from entrypoints.http.routers.public_router import public_router
from infrastructure.config import CmsSettings
from infrastructure.db.session import build_engine_and_session, init_db
from infrastructure.repositories.sqlalchemy_repositories import (
    SqlAlchemyLandingRepository,
    SqlAlchemyPostRepository,
    SqlAlchemyUserRepository,
)
from infrastructure.security.auth_services import (
    JwtTokenService,
    Pbkdf2PasswordHasher,
    SaltedSha256TelemetryHasher,
)
from infrastructure.snapshot.json_exporter import FilesystemSnapshotExporter
from infrastructure.storage.media_storage import (
    LocalMediaStorageAdapter,
    S3MediaStorageAdapter,
    SupabaseStorageAdapter,
    VercelBlobStorageAdapter,
)

_INIT_LOCK = threading.Lock()


def _ensure_initialized(app: FastAPI):
    """Idempotently initialize DB, adapters, seed data, and local /media mount."""
    if getattr(app.state, "initialized", False):
        return app.state.engine

    with _INIT_LOCK:
        if getattr(app.state, "initialized", False):
            return app.state.engine

        settings: CmsSettings = getattr(app.state, "settings", None) or CmsSettings()
        engine, session_factory = build_engine_and_session(
            settings.resolve_database_url(),
            serverless=settings.serverless,
        )
        init_db(engine)

        password_hasher = Pbkdf2PasswordHasher()
        token_service = JwtTokenService(
            settings.jwt_secret,
            settings.jwt_algorithm,
            settings.jwt_ttl_minutes,
        )
        telemetry_hasher = SaltedSha256TelemetryHasher(settings.telemetry_salt)

        media_root: Path | None = None
        media_backend = settings.resolve_media_backend()
        if media_backend == "s3":
            media_storage = S3MediaStorageAdapter(
                settings.s3_bucket,
                settings.s3_region,
                settings.s3_public_base_url,
            )
        elif media_backend == "supabase":
            media_storage = SupabaseStorageAdapter(
                settings.supabase_url,
                settings.supabase_service_key,
                settings.supabase_bucket,
            )
        elif media_backend == "vercel_blob":
            media_storage = VercelBlobStorageAdapter()
        else:
            if os.environ.get("VERCEL") and settings.media_root == "./uploads":
                media_root = Path("/tmp/cms-media")
            else:
                media_root = settings.resolve_media_root()
            media_storage = LocalMediaStorageAdapter(media_root, settings.media_public_prefix)

        snapshot_exporter = FilesystemSnapshotExporter(settings.resolve_data_dir())

        app.state.settings = settings
        app.state.engine = engine
        app.state.session_factory = session_factory
        app.state.password_hasher = password_hasher
        app.state.token_service = token_service
        app.state.telemetry_hasher = telemetry_hasher
        app.state.media_storage = media_storage
        app.state.snapshot_exporter = snapshot_exporter

        from infrastructure.seed.bootstrap_seed import bootstrap_seed

        user_repo = SqlAlchemyUserRepository(session_factory)
        post_repo = SqlAlchemyPostRepository(session_factory)
        landing_repo = SqlAlchemyLandingRepository(session_factory)
        bootstrap_seed(settings, user_repo, post_repo, landing_repo, password_hasher)

        if media_backend == "local" and media_root is not None:
            media_root.mkdir(parents=True, exist_ok=True)
            mounted = {r.name for r in app.routes if hasattr(r, "name")}
            if "media" not in mounted:
                app.mount(
                    "/media",
                    StaticFiles(directory=str(media_root), check_dir=False),
                    name="media",
                )

        app.state.initialized = True
        return engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    engine = _ensure_initialized(app)
    yield
    app.state.initialized = False
    if engine is not None:
        engine.dispose()


def create_app(settings: CmsSettings | None = None) -> FastAPI:
    resolved_settings = settings or CmsSettings()
    app = FastAPI(
        title="Emmanuel CMS API",
        version="1.0.0",
        lifespan=lifespan,
    )
    app.state.settings = resolved_settings
    app.state.initialized = False

    register_exception_handlers(app)

    @app.middleware("http")
    async def ensure_state_middleware(request: Request, call_next):
        _ensure_initialized(request.app)
        return await call_next(request)

    cors_origins = resolved_settings.cors_origin_list() or ["*"]
    allow_creds = "*" not in cors_origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
        allow_credentials=allow_creds,
    )

    app.include_router(public_router)
    app.include_router(auth_router)
    app.include_router(admin_router)

    return app


app = create_app()
