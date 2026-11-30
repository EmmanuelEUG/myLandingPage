"""CMS API composition root — lifespan, CORS, routers, static /media mount."""
from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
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
from infrastructure.storage.media_storage import LocalMediaStorageAdapter, S3MediaStorageAdapter


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings: CmsSettings = getattr(app.state, "settings", None) or CmsSettings()

    engine, session_factory = build_engine_and_session(settings.database_url)
    init_db(engine)

    # Build adapters
    password_hasher = Pbkdf2PasswordHasher()
    token_service = JwtTokenService(
        settings.jwt_secret,
        settings.jwt_algorithm,
        settings.jwt_ttl_minutes,
    )
    telemetry_hasher = SaltedSha256TelemetryHasher(settings.telemetry_salt)

    if settings.media_backend == "s3":
        media_storage = S3MediaStorageAdapter(
            settings.s3_bucket,
            settings.s3_region,
            settings.s3_public_base_url,
        )
        media_root: Path | None = None
    else:
        media_root = settings.resolve_media_root()
        media_storage = LocalMediaStorageAdapter(media_root, settings.media_public_prefix)

    snapshot_exporter = FilesystemSnapshotExporter(settings.resolve_data_dir())

    # Persist on app.state for DI
    app.state.settings = settings
    app.state.session_factory = session_factory
    app.state.password_hasher = password_hasher
    app.state.token_service = token_service
    app.state.telemetry_hasher = telemetry_hasher
    app.state.media_storage = media_storage
    app.state.snapshot_exporter = snapshot_exporter

    # Bootstrap seed (idempotent)
    from infrastructure.seed.bootstrap_seed import bootstrap_seed

    user_repo = SqlAlchemyUserRepository(session_factory)
    post_repo = SqlAlchemyPostRepository(session_factory)
    landing_repo = SqlAlchemyLandingRepository(session_factory)

    bootstrap_seed(settings, user_repo, post_repo, landing_repo, password_hasher)

    # Mount static /media for local backend (must be done during lifespan
    # because we need to know media_root; mount only once)
    if settings.media_backend != "s3" and media_root is not None:
        media_root.mkdir(parents=True, exist_ok=True)
        # Avoid duplicate mounts when lifespan restarts (e.g. tests)
        mounted = {r.name for r in app.routes if hasattr(r, "name")}
        if "media" not in mounted:
            app.mount(
                "/media",
                StaticFiles(directory=str(media_root), check_dir=False),
                name="media",
            )

    yield

    engine.dispose()


def create_app(settings: CmsSettings | None = None) -> FastAPI:
    resolved_settings = settings or CmsSettings()
    app = FastAPI(
        title="Emmanuel CMS API",
        version="1.0.0",
        lifespan=lifespan,
    )
    app.state.settings = resolved_settings

    # Exception handlers (registered before routers so they catch everything)
    register_exception_handlers(app)

    cors_origins = resolved_settings.cors_origin_list() or ["*"]
    allow_creds = "*" not in cors_origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
        allow_credentials=allow_creds,
    )

    # Routers
    app.include_router(public_router)
    app.include_router(auth_router)
    app.include_router(admin_router)

    return app


app = create_app()
