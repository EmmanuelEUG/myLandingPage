from __future__ import annotations

from dataclasses import dataclass
from uuid import uuid4

from application.ports import MediaRepositoryPort, MediaStoragePort
from domain.entities import MediaAsset, validate_media_upload
from domain.errors import NotFoundError


@dataclass(slots=True)
class UploadMediaAsset:
    """Validate, store binary content, and persist media asset metadata."""

    media_repo: MediaRepositoryPort
    media_storage: MediaStoragePort

    def execute(self, filename: str, content: bytes, mime_type: str) -> MediaAsset:
        validate_media_upload(filename, mime_type, len(content))
        normalized_mime = (mime_type or "").split(";", 1)[0].strip().lower()
        stored = self.media_storage.store(filename, content, normalized_mime)

        asset = MediaAsset(
            id=uuid4().hex,
            filename=stored.filename,
            original_name=filename,
            mime_type=normalized_mime,
            size_bytes=len(content),
            storage_key=stored.storage_key,
            public_url=stored.public_url,
        )
        return self.media_repo.save(asset)


@dataclass(slots=True)
class ListMediaAssets:
    """List uploaded media asset metadata records."""

    media_repo: MediaRepositoryPort

    def execute(self, limit: int = 50, offset: int = 0) -> list[MediaAsset]:
        return self.media_repo.list_all(limit=limit, offset=offset)


@dataclass(slots=True)
class DeleteMediaAsset:
    """Delete an uploaded media asset from both binary storage and metadata store."""

    media_repo: MediaRepositoryPort
    media_storage: MediaStoragePort

    def execute(self, asset_id: str) -> None:
        asset = self.media_repo.get_by_id(asset_id)
        if asset is None:
            raise NotFoundError(f"Media asset '{asset_id}' not found.")
        self.media_storage.delete(asset.storage_key)
        self.media_repo.delete(asset_id)
