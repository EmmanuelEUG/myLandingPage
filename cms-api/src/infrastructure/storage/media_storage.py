from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any
from uuid import uuid4

from application.ports import StoredMediaResult
from domain.entities import validate_media_upload
from domain.errors import MediaRejectedError, ValidationDomainError


def _verify_magic_bytes(content: bytes, normalized_mime: str) -> None:
    if normalized_mime == "image/png":
        valid = content.startswith(b"\x89PNG\r\n\x1a\n")
    elif normalized_mime == "image/jpeg":
        valid = content.startswith(b"\xff\xd8\xff")
    elif normalized_mime == "image/gif":
        valid = content.startswith(b"GIF87a") or content.startswith(b"GIF89a")
    elif normalized_mime == "image/webp":
        valid = len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    else:
        valid = False

    if not valid:
        raise MediaRejectedError("File content does not match declared image MIME type.")


def _prepare_media_upload(
    filename: str, content: bytes, mime_type: str
) -> tuple[str, str, str]:
    """Validate upload metadata and magic bytes, returning (stored_name, storage_key, mime)."""
    validate_media_upload(filename, mime_type, len(content))
    normalized_mime = (mime_type or "").split(";", 1)[0].strip().lower()
    _verify_magic_bytes(content, normalized_mime)

    clean_name = (filename or "").strip()
    ext = f".{clean_name.rsplit('.', 1)[-1].lower()}" if "." in clean_name else ""
    now = datetime.now(timezone.utc)
    stored_filename = f"{uuid4().hex}{ext}"
    storage_key = f"{now:%Y/%m}/{stored_filename}"
    return stored_filename, storage_key, normalized_mime


def _validate_storage_key(storage_key: str) -> PurePosixPath:
    """Ensure a storage key is a safe relative path without traversal segments."""
    if not isinstance(storage_key, str) or not storage_key.strip():
        raise ValidationDomainError("Storage key must be a non-empty string.")
    if "\x00" in storage_key or "\\" in storage_key or storage_key.startswith("/"):
        raise MediaRejectedError("Invalid storage key.")
    posix = PurePosixPath(storage_key)
    if posix.is_absolute() or any(part in ("", ".", "..") for part in posix.parts):
        raise MediaRejectedError("Path traversal detected in storage key.")
    return posix


class LocalMediaStorageAdapter:
    """Local filesystem media storage adapter with magic-bytes and traversal guards."""

    def __init__(self, base_dir: Path, public_prefix: str = "/media") -> None:
        self._base_dir = Path(base_dir).resolve()
        self._public_prefix = "/" + public_prefix.strip("/") if public_prefix.strip("/") else ""

    def store(self, filename: str, content: bytes, mime_type: str) -> StoredMediaResult:
        stored_filename, storage_key, _ = _prepare_media_upload(filename, content, mime_type)
        target = self._resolve_safe_target(storage_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)

        public_url = (
            f"{self._public_prefix}/{storage_key}"
            if self._public_prefix
            else f"/{storage_key}"
        )
        return StoredMediaResult(
            filename=stored_filename,
            storage_key=storage_key,
            public_url=public_url,
        )

    def delete(self, storage_key: str) -> None:
        target = self._resolve_safe_target(storage_key)
        if target.exists() and target.is_file():
            target.unlink()

    def _resolve_safe_target(self, storage_key: str) -> Path:
        posix = _validate_storage_key(storage_key)
        candidate = (self._base_dir / Path(*posix.parts)).resolve()
        try:
            candidate.relative_to(self._base_dir)
        except ValueError as exc:
            raise MediaRejectedError("Storage target escapes configured media root.") from exc
        if candidate == self._base_dir:
            raise MediaRejectedError("Invalid storage target.")
        return candidate


class S3MediaStorageAdapter:
    """AWS S3 media storage adapter using an injected client or lazy boto3 import."""

    def __init__(
        self,
        bucket: str,
        region: str = "us-east-1",
        public_base_url: str = "",
        client: Any = None,
    ) -> None:
        if not bucket or not bucket.strip():
            raise ValidationDomainError("S3 bucket name must be configured.")
        self._bucket = bucket.strip()
        self._region = region.strip() or "us-east-1"
        self._public_base_url = public_base_url.rstrip("/")
        self._client = client

    def _get_client(self) -> Any:
        if self._client is not None:
            return self._client
        try:
            import boto3  # type: ignore[import-not-found]
        except ImportError as exc:
            raise RuntimeError(
                "boto3 is required when CMS_MEDIA_BACKEND='s3'. Install boto3 to use S3 storage."
            ) from exc
        self._client = boto3.client("s3", region_name=self._region)
        return self._client

    def store(self, filename: str, content: bytes, mime_type: str) -> StoredMediaResult:
        stored_filename, storage_key, normalized_mime = _prepare_media_upload(
            filename, content, mime_type
        )
        self._get_client().put_object(
            Bucket=self._bucket,
            Key=storage_key,
            Body=content,
            ContentType=normalized_mime,
        )
        if self._public_base_url:
            public_url = f"{self._public_base_url}/{storage_key}"
        else:
            public_url = f"https://{self._bucket}.s3.{self._region}.amazonaws.com/{storage_key}"
        return StoredMediaResult(
            filename=stored_filename,
            storage_key=storage_key,
            public_url=public_url,
        )

    def delete(self, storage_key: str) -> None:
        posix = _validate_storage_key(storage_key)
        self._get_client().delete_object(
            Bucket=self._bucket,
            Key=posix.as_posix(),
        )
