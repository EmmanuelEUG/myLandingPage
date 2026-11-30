from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
import math
import re
from typing import Any

from .errors import MediaRejectedError, ValidationDomainError
from .value_objects import MetricsPeriod, Slug

MAX_MEDIA_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_MEDIA_MIME_EXTENSIONS: dict[str, frozenset[str]] = {
    "image/png": frozenset({".png"}),
    "image/jpeg": frozenset({".jpg", ".jpeg"}),
    "image/webp": frozenset({".webp"}),
    "image/gif": frozenset({".gif"}),
}

ALLOWED_BLOCK_TYPES: frozenset[str] = frozenset(
    {"paragraph", "h2", "h3", "code", "callout", "list", "quote", "image", "divider"}
)
ALLOWED_CALLOUT_VARIANTS: frozenset[str] = frozenset(
    {"info", "tip", "warning", "danger", "violet", "pink", "cyan"}
)
ALLOWED_TELEMETRY_CONTENT_TYPES: frozenset[str] = frozenset(
    {"landing", "blog", "project", "event"}
)
ALLOWED_TELEMETRY_EVENT_TYPES: frozenset[str] = frozenset({"pageview", "dwell"})

_WORD_RE = re.compile(r"\S+")


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _count_words(text: str) -> int:
    if not text:
        return 0
    return len(_WORD_RE.findall(text))


def validate_media_upload(filename: str, mime_type: str, size_bytes: int) -> None:
    """Validate uploaded media filename, MIME type, extension match, and <= 5 MB size."""
    if not isinstance(size_bytes, int) or size_bytes <= 0:
        raise MediaRejectedError("Uploaded media file must be non-empty.")
    if size_bytes > MAX_MEDIA_SIZE_BYTES:
        raise MediaRejectedError(
            f"Uploaded media exceeds maximum allowed size of {MAX_MEDIA_SIZE_BYTES} bytes."
        )

    normalized_mime = (mime_type or "").split(";", 1)[0].strip().lower()
    allowed_exts = ALLOWED_MEDIA_MIME_EXTENSIONS.get(normalized_mime)
    if allowed_exts is None:
        raise MediaRejectedError(f"Unsupported media MIME type '{mime_type}'.")

    clean_name = (filename or "").strip()
    ext = f".{clean_name.rsplit('.', 1)[-1].lower()}" if "." in clean_name else ""
    if ext not in allowed_exts:
        raise MediaRejectedError(
            f"File extension '{ext or '<none>'}' does not match MIME type '{normalized_mime}'."
        )


class PostStatus(str, Enum):
    """Editorial lifecycle status for a blog post."""

    DRAFT = "draft"
    REVIEW = "review"
    PUBLISHED = "published"
    ARCHIVED = "archived"

    def can_transition_to(self, target: PostStatus) -> bool:
        """Return whether transitioning from this status to target is permitted."""
        return target in _VALID_POST_TRANSITIONS[self]


_VALID_POST_TRANSITIONS: dict[PostStatus, frozenset[PostStatus]] = {
    PostStatus.DRAFT: frozenset({PostStatus.REVIEW, PostStatus.PUBLISHED, PostStatus.ARCHIVED}),
    PostStatus.REVIEW: frozenset({PostStatus.DRAFT, PostStatus.PUBLISHED, PostStatus.ARCHIVED}),
    PostStatus.PUBLISHED: frozenset({PostStatus.DRAFT, PostStatus.ARCHIVED}),
    PostStatus.ARCHIVED: frozenset({PostStatus.DRAFT}),
}


@dataclass(slots=True)
class ContentBlock:
    """Structured content block inside a blog post."""

    id: str = ""
    type: str = "paragraph"
    text: str = ""
    ordered: bool = False
    items: list[str] = field(default_factory=list)
    language: str = ""
    filename: str = ""
    highlight_lines: list[int] = field(default_factory=list)
    show_line_numbers: bool = False
    caption: str = ""
    code: str = ""
    variant: str = "info"
    title: str = ""
    cite: str = ""
    url: str = ""
    alt: str = ""
    images: list[dict[str, Any]] = field(default_factory=list)

    def __post_init__(self) -> None:
        if self.type not in ALLOWED_BLOCK_TYPES:
            raise ValidationDomainError(f"Unsupported content block type '{self.type}'.")
        if self.variant and self.variant not in ALLOWED_CALLOUT_VARIANTS:
            raise ValidationDomainError(f"Unsupported callout variant '{self.variant}'.")

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> ContentBlock:
        """Build a ContentBlock from a raw mapping, supporting legacy tone/author keys."""
        variant = raw.get("variant") or raw.get("tone") or "info"
        cite = raw.get("cite") or raw.get("author") or ""
        return cls(
            id=str(raw.get("id", "")),
            type=str(raw.get("type", "paragraph")),
            text=str(raw.get("text", "")),
            ordered=bool(raw.get("ordered", False)),
            items=[str(item) for item in (raw.get("items") or [])],
            language=str(raw.get("language", "")),
            filename=str(raw.get("filename", "")),
            highlight_lines=[int(line) for line in (raw.get("highlight_lines") or [])],
            show_line_numbers=bool(raw.get("show_line_numbers", False)),
            caption=str(raw.get("caption", "")),
            code=str(raw.get("code", "")),
            variant=str(variant),
            title=str(raw.get("title", "")),
            cite=str(cite),
            url=str(raw.get("url", "")),
            alt=str(raw.get("alt", "")),
            images=list(raw.get("images") or []),
        )

    def word_count(self) -> int:
        """Count readable words contained in this block."""
        parts = [self.text, self.title, self.cite, self.caption, self.code, " ".join(self.items)]
        for img in self.images:
            if isinstance(img, dict):
                parts.append(str(img.get("caption", "")))
                parts.append(str(img.get("alt", "")))
        return sum(_count_words(part) for part in parts)


@dataclass(slots=True)
class BlogPost:
    """Blog article aggregate enforcing lifecycle transitions and publish invariants."""

    id: str
    tenant_id: str = "default"
    slug: str = ""
    title: str = ""
    excerpt: str = ""
    content_markdown: str = ""
    blocks: list[ContentBlock] = field(default_factory=list)
    category: str = ""
    tags: list[str] = field(default_factory=list)
    status: PostStatus = PostStatus.DRAFT
    cover_image: str = ""
    author: str = ""
    reading_time_min: int = 0
    show_toc: bool = True
    seo_title: str = ""
    seo_description: str = ""
    published_at: datetime | None = None
    created_at: datetime = field(default_factory=_utc_now)
    updated_at: datetime = field(default_factory=_utc_now)

    def __post_init__(self) -> None:
        if isinstance(self.slug, Slug):
            self.slug = self.slug.value
        if not isinstance(self.status, PostStatus):
            try:
                self.status = PostStatus(self.status)
            except ValueError as exc:
                raise ValidationDomainError(f"Invalid post status '{self.status}'.") from exc
        if self.reading_time_min <= 0:
            self.reading_time_min = self.calculate_reading_time_min()
        if self.status == PostStatus.PUBLISHED:
            self._validate_publishable()

    def _validate_publishable(self) -> None:
        if not isinstance(self.title, str) or not self.title.strip():
            raise ValidationDomainError("Publishing a blog post requires a non-empty title.")
        Slug(self.slug)

    def calculate_reading_time_min(self, words_per_minute: int = 200) -> int:
        """Deterministically estimate reading time in whole minutes (>= 1)."""
        if words_per_minute <= 0:
            raise ValidationDomainError("words_per_minute must be positive.")
        if self.blocks:
            words = sum(block.word_count() for block in self.blocks)
        else:
            words = _count_words(self.content_markdown)
        if words == 0:
            return 1
        return max(1, math.ceil(words / words_per_minute))

    def transition_to(self, target: PostStatus, *, now: datetime | None = None) -> None:
        """Transition post status according to editorial state machine rules."""
        if isinstance(target, PostStatus):
            next_status = target
        else:
            try:
                next_status = PostStatus(target)
            except ValueError as exc:
                raise ValidationDomainError(f"Invalid post status '{target}'.") from exc
        if next_status != self.status and not self.status.can_transition_to(next_status):
            raise ValidationDomainError(
                f"Invalid post status transition from '{self.status.value}' to '{next_status.value}'."
            )
        if next_status == PostStatus.PUBLISHED:
            self._validate_publishable()
            if self.published_at is None:
                self.published_at = now or _utc_now()
        self.status = next_status
        self.updated_at = now or _utc_now()


class UserRole(str, Enum):
    """Role-based access control levels."""

    ADMIN = "admin"
    EDITOR = "editor"


@dataclass(slots=True)
class User:
    """CMS authenticated operator account."""

    id: str
    email: str
    username: str
    display_name: str = ""
    password_hash: str = ""
    role: UserRole = UserRole.EDITOR
    tenant_id: str = "default"
    is_active: bool = True
    created_at: datetime = field(default_factory=_utc_now)

    def __post_init__(self) -> None:
        email = self.email.strip() if isinstance(self.email, str) else ""
        local, sep, domain = email.partition("@")
        if not sep or not local or not domain or " " in email:
            raise ValidationDomainError("User email must be a valid non-empty email address.")
        if not isinstance(self.username, str) or not self.username.strip():
            raise ValidationDomainError("User username must be non-empty.")
        if not isinstance(self.role, UserRole):
            try:
                self.role = UserRole(self.role)
            except ValueError as exc:
                raise ValidationDomainError(f"Invalid user role '{self.role}'.") from exc


@dataclass(slots=True)
class LandingProfile:
    """Landing page hero, manifesto, and contact metadata."""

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


@dataclass(slots=True)
class SkillItem:
    """Technology skill card displayed on the landing page."""

    id: str
    name: str
    category_label: str = ""
    icon_url: str = ""
    sort_order: int = 0
    visible: bool = True

    def __post_init__(self) -> None:
        if not isinstance(self.name, str) or not self.name.strip():
            raise ValidationDomainError("SkillItem name must be non-empty.")


@dataclass(slots=True)
class ProjectItem:
    """Portfolio project entry."""

    id: str
    slug: str
    title: str
    subtitle: str = ""
    summary: str = ""
    category_tag: str = ""
    stack_tags: list[str] = field(default_factory=list)
    art_theme: str = ""
    cover_image: str = ""
    repo_links: list[dict[str, str]] = field(default_factory=list)
    demo_url: str = ""
    detail_url: str = ""
    featured: bool = False
    sort_order: int = 0
    visible: bool = True

    def __post_init__(self) -> None:
        if isinstance(self.slug, Slug):
            self.slug = self.slug.value
        Slug(self.slug)
        if not isinstance(self.title, str) or not self.title.strip():
            raise ValidationDomainError("ProjectItem title must be non-empty.")


@dataclass(slots=True)
class EventItem:
    """Portfolio hackathon/community event entry."""

    id: str
    slug: str
    title: str
    location_year: str = ""
    badge: str = ""
    summary: str = ""
    image_url: str = ""
    detail_url: str = ""
    sort_order: int = 0
    visible: bool = True

    def __post_init__(self) -> None:
        if isinstance(self.slug, Slug):
            self.slug = self.slug.value
        Slug(self.slug)
        if not isinstance(self.title, str) or not self.title.strip():
            raise ValidationDomainError("EventItem title must be non-empty.")


@dataclass(slots=True)
class CredentialItem:
    """Certification or academic credential entry."""

    id: str
    year: str
    title: str
    issuer: str = ""
    url: str = ""
    sort_order: int = 0
    visible: bool = True

    def __post_init__(self) -> None:
        if not isinstance(self.title, str) or not self.title.strip():
            raise ValidationDomainError("CredentialItem title must be non-empty.")


@dataclass(slots=True)
class MediaAsset:
    """Uploaded media asset metadata with strict upload validation."""

    id: str
    filename: str
    original_name: str
    mime_type: str
    size_bytes: int
    storage_key: str
    public_url: str
    created_at: datetime = field(default_factory=_utc_now)

    def __post_init__(self) -> None:
        target_name = self.original_name or self.filename
        validate_media_upload(target_name, self.mime_type, self.size_bytes)


@dataclass(slots=True)
class TelemetryEvent:
    """First-party anonymized pageview or dwell telemetry event."""

    id: str
    page_path: str
    content_type: str
    content_slug: str
    visitor_hash: str
    session_id: str
    event_type: str
    dwell_time_sec: int = 0
    is_bounce: bool = True
    referrer: str = ""
    created_at: datetime = field(default_factory=_utc_now)

    def __post_init__(self) -> None:
        if self.content_type not in ALLOWED_TELEMETRY_CONTENT_TYPES:
            raise ValidationDomainError(f"Invalid telemetry content_type '{self.content_type}'.")
        if self.event_type not in ALLOWED_TELEMETRY_EVENT_TYPES:
            raise ValidationDomainError(f"Invalid telemetry event_type '{self.event_type}'.")
        if not isinstance(self.dwell_time_sec, int) or self.dwell_time_sec < 0:
            raise ValidationDomainError("dwell_time_sec must be a non-negative integer.")


@dataclass(slots=True)
class ContentMetricRow:
    """Aggregated telemetry row per content entity."""

    content_type: str
    content_slug: str
    title: str = ""
    views: int = 0
    unique_visitors: int = 0
    avg_dwell_sec: float = 0.0
    bounce_rate: float = 0.0


@dataclass(slots=True)
class DailyTrafficPoint:
    """Daily aggregated telemetry point for time-series charts."""

    date: str
    views: int = 0
    unique_visitors: int = 0
    avg_dwell_sec: float = 0.0


@dataclass(slots=True)
class SectionMetricBreakdown:
    """Aggregated telemetry breakdown per content section."""

    content_type: str
    views: int = 0
    unique_visitors: int = 0
    avg_dwell_sec: float = 0.0
    bounce_rate: float = 0.0


@dataclass(slots=True)
class MetricsDashboard:
    """Complete telemetry analytics snapshot for a reporting period."""

    period: MetricsPeriod
    total_views: int = 0
    unique_visitors: int = 0
    avg_dwell_sec: float = 0.0
    bounce_rate: float = 0.0
    daily_traffic: list[DailyTrafficPoint] = field(default_factory=list)
    section_breakdown: list[SectionMetricBreakdown] = field(default_factory=list)
    top_content: list[ContentMetricRow] = field(default_factory=list)

    def __post_init__(self) -> None:
        if not isinstance(self.period, MetricsPeriod):
            try:
                self.period = MetricsPeriod(self.period)
            except ValueError as exc:
                raise ValidationDomainError(f"Invalid metrics period '{self.period}'.") from exc
