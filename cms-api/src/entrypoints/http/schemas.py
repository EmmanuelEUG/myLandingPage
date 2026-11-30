"""Pydantic v2 request/response DTOs for the CMS HTTP entry-point layer."""
from __future__ import annotations

from dataclasses import asdict
from typing import Any

from pydantic import BaseModel, Field

from domain.entities import BlogPost, MediaAsset, MetricsDashboard, User


# ---------------------------------------------------------------------------
# Request bodies
# ---------------------------------------------------------------------------


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    email: str
    username: str
    password: str
    display_name: str = ""


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class UpsertPostRequest(BaseModel):
    title: str
    slug: str = ""
    excerpt: str = ""
    content_markdown: str = ""
    blocks: list[dict[str, Any]] = Field(default_factory=list)
    category: str = ""
    tags: list[str] = Field(default_factory=list)
    cover_image: str = ""
    author: str = ""
    show_toc: bool = True
    seo_title: str = ""
    seo_description: str = ""
    status: str = "draft"


class TransitionStatusRequest(BaseModel):
    status: str


class UpdateProfileRequest(BaseModel):
    eyebrow: str = ""
    hero_title: str = ""
    hero_accent: str = ""
    hero_lede: str = ""
    manifesto_kicker: str = ""
    manifesto_title: str = ""
    manifesto_accent: str = ""
    manifesto_body: str = ""
    certificates_folder_url: str = ""
    github_url: str = ""
    email: str = ""


class UpsertSectionItemRequest(BaseModel):
    id: str = ""
    name: str = ""
    title: str = ""
    slug: str = ""
    year: str = ""
    issuer: str = ""
    url: str = ""
    subtitle: str = ""
    summary: str = ""
    category_tag: str = ""
    stack_tags: list[str] = Field(default_factory=list)
    art_theme: str = ""
    cover_image: str = ""
    repo_links: list[dict[str, Any]] = Field(default_factory=list)
    demo_url: str = ""
    detail_url: str = ""
    featured: bool = False
    sort_order: int = 0
    visible: bool = True
    category_label: str = ""
    icon_url: str = ""
    location_year: str = ""
    badge: str = ""
    image_url: str = ""


class ReorderRequest(BaseModel):
    ordered_ids: list[str]


class TelemetryCollectRequest(BaseModel):
    page_path: str
    content_type: str
    content_slug: str
    session_id: str
    event_type: str
    dwell_time_sec: int = 0
    is_bounce: bool = True
    referrer: str = ""


# ---------------------------------------------------------------------------
# Response helpers
# ---------------------------------------------------------------------------


def serialize_user(user: User) -> dict[str, Any]:
    """Serialize a User domain entity, omitting password_hash."""
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "display_name": user.display_name,
        "role": user.role.value,
        "tenant_id": user.tenant_id,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def token_response(access_token: str, user: User) -> dict[str, Any]:
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }


def serialize_post(post: BlogPost) -> dict[str, Any]:
    """Serialize a BlogPost domain entity to a full detail dict."""
    from dataclasses import asdict as _asdict
    return {
        "id": post.id,
        "tenant_id": post.tenant_id,
        "slug": post.slug,
        "title": post.title,
        "excerpt": post.excerpt,
        "content_markdown": post.content_markdown,
        "blocks": [_asdict(block) for block in post.blocks],
        "category": post.category,
        "tags": list(post.tags),
        "status": post.status.value,
        "cover_image": post.cover_image,
        "author": post.author,
        "reading_time_min": post.reading_time_min,
        "show_toc": post.show_toc,
        "seo_title": post.seo_title,
        "seo_description": post.seo_description,
        "published_at": post.published_at.isoformat() if post.published_at else None,
        "created_at": post.created_at.isoformat() if post.created_at else None,
        "updated_at": post.updated_at.isoformat() if post.updated_at else None,
    }


def serialize_media_asset(asset: MediaAsset) -> dict[str, Any]:
    return {
        "id": asset.id,
        "filename": asset.filename,
        "original_name": asset.original_name,
        "mime_type": asset.mime_type,
        "size_bytes": asset.size_bytes,
        "storage_key": asset.storage_key,
        "public_url": asset.public_url,
        "created_at": asset.created_at.isoformat() if asset.created_at else None,
    }


def serialize_dashboard(dashboard: MetricsDashboard) -> dict[str, Any]:
    from dataclasses import asdict as _asdict
    return _asdict(dashboard)
