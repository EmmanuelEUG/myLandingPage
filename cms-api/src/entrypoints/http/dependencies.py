"""Dependency injection utilities for the FastAPI HTTP layer."""
from __future__ import annotations

from fastapi import Header, Request

from application.use_cases.auth import GetCurrentUser
from domain.entities import User, UserRole
from domain.errors import ForbiddenError, UnauthorizedError
from infrastructure.config import CmsSettings
from infrastructure.repositories.sqlalchemy_repositories import (
    SqlAlchemyLandingRepository,
    SqlAlchemyMediaRepository,
    SqlAlchemyPostRepository,
    SqlAlchemyTelemetryRepository,
    SqlAlchemyUserRepository,
)
from infrastructure.security.auth_services import (
    JwtTokenService,
    Pbkdf2PasswordHasher,
    SaltedSha256TelemetryHasher,
)
from infrastructure.snapshot.json_exporter import FilesystemSnapshotExporter


def get_settings(request: Request) -> CmsSettings:
    return request.app.state.settings


def get_user_repo(request: Request) -> SqlAlchemyUserRepository:
    return SqlAlchemyUserRepository(request.app.state.session_factory)


def get_post_repo(request: Request) -> SqlAlchemyPostRepository:
    return SqlAlchemyPostRepository(request.app.state.session_factory)


def get_landing_repo(request: Request) -> SqlAlchemyLandingRepository:
    return SqlAlchemyLandingRepository(request.app.state.session_factory)


def get_media_repo(request: Request) -> SqlAlchemyMediaRepository:
    return SqlAlchemyMediaRepository(request.app.state.session_factory)


def get_telemetry_repo(request: Request) -> SqlAlchemyTelemetryRepository:
    return SqlAlchemyTelemetryRepository(request.app.state.session_factory)


def get_media_storage(request: Request):
    return request.app.state.media_storage


def get_token_service(request: Request) -> JwtTokenService:
    return request.app.state.token_service


def get_password_hasher(request: Request) -> Pbkdf2PasswordHasher:
    return request.app.state.password_hasher


def get_telemetry_hasher(request: Request) -> SaltedSha256TelemetryHasher:
    return request.app.state.telemetry_hasher


def get_snapshot_exporter(request: Request) -> FilesystemSnapshotExporter:
    return request.app.state.snapshot_exporter


def require_admin(
    request: Request,
    authorization: str | None = Header(default=None),
) -> User:
    """Validate Bearer token and return the authenticated admin/editor User."""
    if not authorization:
        raise UnauthorizedError("Missing or malformed Authorization header.")
    scheme, sep, token = authorization.strip().partition(" ")
    if not sep or scheme.lower() != "bearer" or not token.strip():
        raise UnauthorizedError("Missing or malformed Authorization header.")
    user_repo = get_user_repo(request)
    token_service = get_token_service(request)
    user = GetCurrentUser(user_repo=user_repo, token_service=token_service).execute(token.strip())
    if user.role not in (UserRole.ADMIN, UserRole.EDITOR):
        raise ForbiddenError("Insufficient role permissions.")
    return user
