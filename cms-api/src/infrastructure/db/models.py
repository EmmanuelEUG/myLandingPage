from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    """Base declarative class for all CMS ORM models."""


class UserModel(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    username: Mapped[str] = mapped_column(String(120), nullable=False)
    display_name: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="editor", nullable=False)
    tenant_id: Mapped[str] = mapped_column(String(64), default="default", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )


class BlogPostModel(Base):
    __tablename__ = "blog_posts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(String(64), default="default", nullable=False)
    slug: Mapped[str] = mapped_column(String(180), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    excerpt: Mapped[str] = mapped_column(Text, default="", nullable=False)
    content_markdown: Mapped[str] = mapped_column(Text, default="", nullable=False)
    blocks_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    category: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    tags_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(32), index=True, default="draft", nullable=False)
    cover_image: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    author: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    reading_time_min: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    show_toc: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    seo_title: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    seo_description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )


class LandingProfileModel(Base):
    __tablename__ = "landing_profiles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default="default")
    eyebrow: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    hero_title: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    hero_accent: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    hero_lede: Mapped[str] = mapped_column(Text, default="", nullable=False)
    manifesto_kicker: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    manifesto_title: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    manifesto_accent: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    manifesto_body: Mapped[str] = mapped_column(Text, default="", nullable=False)
    certificates_folder_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    github_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    email: Mapped[str] = mapped_column(String(255), default="", nullable=False)


class SkillModel(Base):
    __tablename__ = "skills"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    category_label: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    icon_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    visible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class ProjectModel(Base):
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    slug: Mapped[str] = mapped_column(String(180), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    subtitle: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    category_tag: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    stack_tags_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    art_theme: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    cover_image: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    repo_links_json: Mapped[list[dict[str, str]]] = mapped_column(
        JSON, default=list, nullable=False
    )
    demo_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    detail_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    visible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class EventModel(Base):
    __tablename__ = "events"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    slug: Mapped[str] = mapped_column(String(180), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    location_year: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    badge: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    image_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    detail_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    visible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class CredentialModel(Base):
    __tablename__ = "credentials"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    year: Mapped[str] = mapped_column(String(32), default="", nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    issuer: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    visible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class MediaAssetModel(Base):
    __tablename__ = "media_assets"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    original_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(120), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_key: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    public_url: Mapped[str] = mapped_column(String(512), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )


class TelemetryEventModel(Base):
    __tablename__ = "telemetry_events"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    page_path: Mapped[str] = mapped_column(String(512), nullable=False)
    content_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    content_slug: Mapped[str] = mapped_column(String(180), index=True, nullable=False)
    visitor_hash: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    session_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    dwell_time_sec: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_bounce: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    referrer: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, index=True, nullable=False
    )
