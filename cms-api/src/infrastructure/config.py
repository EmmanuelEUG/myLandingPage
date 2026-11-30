from __future__ import annotations

import os
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_CMS_API_ROOT = Path(__file__).resolve().parents[2]
_REPO_ROOT = Path(__file__).resolve().parents[3]


class CmsSettings(BaseSettings):
    """Runtime configuration for the CMS API loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_prefix="CMS_",
        env_file=".env",
        extra="ignore",
    )

    database_url: str = "sqlite:///./cms.db"
    jwt_secret: str = "change-me-dev-secret-at-least-32-chars"
    jwt_algorithm: str = "HS256"
    jwt_ttl_minutes: int = 720
    admin_email: str = "admin@example.com"
    admin_username: str = "emmanuel"
    admin_display_name: str = "Emmanuel Urbina Guerrero"
    admin_password: str = "change-me-admin-password"
    allow_registration: bool = False
    media_backend: str = "local"
    media_root: str = "./uploads"
    media_public_prefix: str = "/media"
    s3_bucket: str = ""
    s3_region: str = "us-east-1"
    s3_public_base_url: str = ""
    supabase_url: str = ""
    supabase_service_key: str = ""
    supabase_bucket: str = "cms-media"
    serverless: bool = False
    cors_origins: str = "http://127.0.0.1:5500,http://localhost:5173"
    telemetry_salt: str = "change-me-telemetry-salt"
    data_dir: str = "../data"

    def cors_origin_list(self) -> list[str]:
        """Return configured CORS origins as a cleaned list of non-empty strings."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def resolve_data_dir(self) -> Path:
        """Resolve the static JSON snapshot directory across cwd or standalone repo invocations."""
        raw = Path(self.data_dir)
        if raw.is_absolute():
            return raw
        cwd_candidate = raw.resolve()
        if cwd_candidate.exists():
            return cwd_candidate
        cms_relative = (_CMS_API_ROOT / raw).resolve()
        if cms_relative.exists():
            return cms_relative
        repo_fallback = (_REPO_ROOT / "data").resolve()
        if repo_fallback.exists():
            return repo_fallback
        bundled_fallback = (_CMS_API_ROOT / "seed_data").resolve()
        if bundled_fallback.exists():
            return bundled_fallback
        return cms_relative

    def resolve_database_url(self) -> str:
        """Return configured DB URL, falling back to /tmp/cms.db on read-only Vercel filesystems."""
        if os.environ.get("VERCEL") and self.database_url == "sqlite:///./cms.db":
            return "sqlite:////tmp/cms.db"
        return self.database_url

    def resolve_media_backend(self) -> str:
        """Resolve media storage backend, auto-selecting vercel_blob when BLOB_READ_WRITE_TOKEN exists on Vercel."""
        if (
            self.media_backend == "local"
            and os.environ.get("VERCEL")
            and os.environ.get("BLOB_READ_WRITE_TOKEN")
        ):
            return "vercel_blob"
        return self.media_backend

    def resolve_media_root(self) -> Path:
        """Resolve the local media upload directory reliably regardless of cwd."""
        raw = Path(self.media_root)
        if raw.is_absolute():
            return raw
        return (_CMS_API_ROOT / raw).resolve()
