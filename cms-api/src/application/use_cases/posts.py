from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from application.ports import PostRepositoryPort
from domain.entities import BlogPost, ContentBlock, PostStatus
from domain.errors import ConflictError, NotFoundError, ValidationDomainError
from domain.value_objects import Slug


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _format_datetime(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    return dt.isoformat()


def _parse_post_status(raw_status: str) -> PostStatus:
    try:
        return PostStatus(raw_status)
    except ValueError as exc:
        raise ValidationDomainError(f"Invalid post status '{raw_status}'.") from exc


def serialize_post_summary(post: BlogPost) -> dict[str, Any]:
    """Serialize a BlogPost to the lightweight summary shape used in portfolio payloads."""
    return {
        "id": post.id,
        "slug": post.slug,
        "title": post.title,
        "excerpt": post.excerpt,
        "category": post.category,
        "tags": list(post.tags),
        "status": post.status.value,
        "cover_image": post.cover_image,
        "author": post.author,
        "reading_time_min": post.reading_time_min,
        "published_at": _format_datetime(post.published_at),
    }


def serialize_post_detail(post: BlogPost) -> dict[str, Any]:
    """Serialize a BlogPost to the full detail shape used in static snapshots."""
    summary = serialize_post_summary(post)
    summary.update(
        {
            "content_markdown": post.content_markdown,
            "blocks": [asdict(block) for block in post.blocks],
            "show_toc": post.show_toc,
            "seo_title": post.seo_title,
            "seo_description": post.seo_description,
            "created_at": _format_datetime(post.created_at),
            "updated_at": _format_datetime(post.updated_at),
        }
    )
    return summary


@dataclass(slots=True)
class ListPublicPosts:
    """List published blog posts ordered for public consumption."""

    post_repo: PostRepositoryPort

    def execute(self, limit: int = 20, offset: int = 0) -> list[BlogPost]:
        return self.post_repo.list_published(limit=limit, offset=offset)


@dataclass(slots=True)
class GetPublicPost:
    """Fetch a single published blog post by slug."""

    post_repo: PostRepositoryPort

    def execute(self, slug: str) -> BlogPost:
        post = self.post_repo.get_by_slug(slug)
        if post is None or post.status != PostStatus.PUBLISHED:
            raise NotFoundError(f"Published post '{slug}' not found.")
        return post


@dataclass(slots=True)
class ListAdminPosts:
    """List all blog posts for CMS administration, optionally filtered by status."""

    post_repo: PostRepositoryPort

    def execute(
        self, limit: int = 50, offset: int = 0, status: str | None = None
    ) -> list[BlogPost]:
        normalized_status: str | None = None
        if status is not None and status.strip():
            normalized_status = _parse_post_status(status.strip()).value
        return self.post_repo.list_all(
            limit=limit, offset=offset, status=normalized_status
        )


@dataclass(slots=True)
class UpsertPost:
    """Create or update a blog post, enforcing slug uniqueness and lifecycle rules."""

    post_repo: PostRepositoryPort

    def execute(
        self, payload: dict[str, Any], post_id: str | None = None
    ) -> BlogPost:
        existing: BlogPost | None = None
        if post_id is not None:
            existing = self.post_repo.get_by_id(post_id)
            if existing is None:
                raise NotFoundError(f"Post '{post_id}' not found.")
            target_id = existing.id
        else:
            raw_id = payload.get("id")
            if raw_id:
                target_id = str(raw_id)
                existing = self.post_repo.get_by_id(target_id)
            else:
                target_id = uuid4().hex

        title = str(payload.get("title", existing.title if existing else ""))
        slug = self._resolve_slug(payload, title, existing)

        other = self.post_repo.get_by_slug(slug)
        if other is not None and other.id != target_id:
            raise ConflictError(f"A post with slug '{slug}' already exists.")

        blocks = self._resolve_blocks(payload, existing)
        tags_raw = payload.get("tags", existing.tags if existing else [])
        tags = [str(tag) for tag in (tags_raw or [])]

        now = _utc_now()
        initial_status = existing.status if existing else PostStatus.DRAFT
        published_at = existing.published_at if existing else None

        if existing is None and payload.get("status") is not None:
            initial_status = _parse_post_status(str(payload["status"]))
            if initial_status == PostStatus.PUBLISHED and published_at is None:
                published_at = now

        post = BlogPost(
            id=target_id,
            tenant_id=str(
                payload.get("tenant_id", existing.tenant_id if existing else "default")
            ),
            slug=slug,
            title=title,
            excerpt=str(payload.get("excerpt", existing.excerpt if existing else "")),
            content_markdown=str(
                payload.get(
                    "content_markdown",
                    existing.content_markdown if existing else "",
                )
            ),
            blocks=blocks,
            category=str(payload.get("category", existing.category if existing else "")),
            tags=tags,
            status=initial_status,
            cover_image=str(
                payload.get("cover_image", existing.cover_image if existing else "")
            ),
            author=str(payload.get("author", existing.author if existing else "")),
            reading_time_min=0,
            show_toc=bool(
                payload.get("show_toc", existing.show_toc if existing else True)
            ),
            seo_title=str(
                payload.get("seo_title", existing.seo_title if existing else "")
            ),
            seo_description=str(
                payload.get(
                    "seo_description",
                    existing.seo_description if existing else "",
                )
            ),
            published_at=published_at,
            created_at=existing.created_at if existing else now,
            updated_at=now,
        )

        if existing is not None and payload.get("status") is not None:
            target_status = _parse_post_status(str(payload["status"]))
            post.transition_to(target_status, now=now)

        post.reading_time_min = post.calculate_reading_time_min()
        return self.post_repo.save(post)

    @staticmethod
    def _resolve_slug(
        payload: dict[str, Any], title: str, existing: BlogPost | None
    ) -> str:
        raw_slug = payload.get("slug")
        if raw_slug is not None and str(raw_slug).strip():
            return Slug(str(raw_slug).strip()).value
        if existing is not None and existing.slug:
            return existing.slug
        return Slug.from_text(title).value

    @staticmethod
    def _resolve_blocks(
        payload: dict[str, Any], existing: BlogPost | None
    ) -> list[ContentBlock]:
        if "blocks" in payload and payload["blocks"] is not None:
            return [
                block if isinstance(block, ContentBlock) else ContentBlock.from_dict(block)
                for block in payload["blocks"]
            ]
        return list(existing.blocks) if existing else []


@dataclass(slots=True)
class TransitionPostStatus:
    """Transition an existing blog post to a new editorial lifecycle state."""

    post_repo: PostRepositoryPort

    def execute(self, post_id: str, target_status: str) -> BlogPost:
        post = self.post_repo.get_by_id(post_id)
        if post is None:
            raise NotFoundError(f"Post '{post_id}' not found.")
        parsed_status = _parse_post_status(target_status)
        post.transition_to(parsed_status)
        return self.post_repo.save(post)


@dataclass(slots=True)
class DeletePost:
    """Delete an existing blog post by ID."""

    post_repo: PostRepositoryPort

    def execute(self, post_id: str) -> None:
        post = self.post_repo.get_by_id(post_id)
        if post is None:
            raise NotFoundError(f"Post '{post_id}' not found.")
        self.post_repo.delete(post_id)
