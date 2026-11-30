from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol, runtime_checkable


@dataclass(frozen=True, slots=True)
class StoredMediaResult:
    """Result returned by a media storage adapter after persisting binary content."""

    filename: str
    storage_key: str
    public_url: str


@runtime_checkable
class MediaStoragePort(Protocol):
    """Binary storage contract for uploaded media assets."""

    def store(self, filename: str, content: bytes, mime_type: str) -> StoredMediaResult: ...

    def delete(self, storage_key: str) -> None: ...


@runtime_checkable
class TokenServicePort(Protocol):
    """Authentication token issuing and verification contract."""

    def create_token(self, subject: str, role: str) -> str: ...

    def decode_token(self, token: str) -> dict[str, Any]: ...


@runtime_checkable
class PasswordHasherPort(Protocol):
    """Password hashing and verification contract."""

    def hash_password(self, plain: str) -> str: ...

    def verify_password(self, plain: str, hashed: str) -> bool: ...


@runtime_checkable
class TelemetryHasherPort(Protocol):
    """One-way privacy-preserving visitor hashing contract."""

    def hash_visitor(self, raw_identifier: str) -> str: ...


@runtime_checkable
class SnapshotExportPort(Protocol):
    """Static JSON snapshot export contract for frontend fallback data."""

    def export_portfolio(self, payload: dict[str, Any]) -> str: ...

    def export_blog_posts(self, posts: list[dict[str, Any]]) -> str: ...
