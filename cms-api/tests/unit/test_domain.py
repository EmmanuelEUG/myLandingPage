from __future__ import annotations

import ast
from datetime import datetime, timezone
from pathlib import Path

import pytest

from domain.entities import (
    BlogPost,
    ContentBlock,
    ContentMetricRow,
    CredentialItem,
    DailyTrafficPoint,
    EventItem,
    LandingProfile,
    MediaAsset,
    MetricsDashboard,
    PostStatus,
    ProjectItem,
    SectionMetricBreakdown,
    SkillItem,
    TelemetryEvent,
    User,
    UserRole,
    validate_media_upload,
)
from domain.errors import (
    ConflictError,
    DomainError,
    ForbiddenError,
    MediaRejectedError,
    NotFoundError,
    UnauthorizedError,
    ValidationDomainError,
)
from domain.value_objects import MetricsPeriod, Slug

FORBIDDEN_DOMAIN_IMPORTS = {
    "fastapi",
    "pydantic",
    "pydantic_settings",
    "sqlalchemy",
    "boto3",
    "botocore",
    "os",
    "pathlib",
    "sqlite3",
    "httpx",
    "jwt",
    "psycopg",
}

ALLOWED_STDLIB_IMPORTS = {
    "__future__",
    "dataclasses",
    "datetime",
    "enum",
    "math",
    "re",
    "typing",
    "uuid",
}


def test_domain_layer_has_zero_forbidden_imports() -> None:
    domain_dir = Path(__file__).resolve().parents[2] / "src" / "domain"
    py_files = sorted(domain_dir.glob("*.py"))
    assert py_files, "Expected Python modules in cms-api/src/domain/"

    for file_path in py_files:
        tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=str(file_path))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    root_mod = alias.name.split(".")[0]
                    assert root_mod not in FORBIDDEN_DOMAIN_IMPORTS, (
                        f"Forbidden import '{alias.name}' in {file_path.name}"
                    )
                    assert root_mod in ALLOWED_STDLIB_IMPORTS, (
                        f"Non-allowlisted import '{alias.name}' in {file_path.name}"
                    )
            elif isinstance(node, ast.ImportFrom):
                if node.level > 0:
                    # Relative import within domain/
                    continue
                assert node.module is not None
                root_mod = node.module.split(".")[0]
                assert root_mod not in FORBIDDEN_DOMAIN_IMPORTS, (
                    f"Forbidden import from '{node.module}' in {file_path.name}"
                )
                assert root_mod in ALLOWED_STDLIB_IMPORTS, (
                    f"Non-allowlisted import from '{node.module}' in {file_path.name}"
                )


def test_domain_errors_hierarchy() -> None:
    for err_cls in (
        NotFoundError,
        ConflictError,
        ValidationDomainError,
        UnauthorizedError,
        ForbiddenError,
        MediaRejectedError,
    ):
        err = err_cls("something failed")
        assert isinstance(err, DomainError)
        assert str(err) == "something failed"


def test_slug_normalization_and_validation() -> None:
    assert Slug.from_text("Cómo diseñamos NasKob 2026!").value == "como-disenamos-naskob-2026"
    assert Slug.from_text("  Hola   Mundo --- España ").value == "hola-mundo-espana"
    assert str(Slug("arquitectura-hexagonal-1")) == "arquitectura-hexagonal-1"

    for invalid in ("", "   ", "UpperCase", "has spaces", "-leading", "trailing-", "a--b", "bad_char"):
        with pytest.raises(ValidationDomainError):
            Slug(invalid)

    with pytest.raises(ValidationDomainError):
        Slug.from_text("!!!")


def test_metrics_period_days() -> None:
    expected = {
        MetricsPeriod.ONE_DAY: 1,
        MetricsPeriod.SEVEN_DAYS: 7,
        MetricsPeriod.FOURTEEN_DAYS: 14,
        MetricsPeriod.THIRTY_DAYS: 30,
        MetricsPeriod.NINETY_DAYS: 90,
        MetricsPeriod.ONE_YEAR: 365,
    }
    for period, days in expected.items():
        assert period.days() == days


def test_post_status_state_machine_transitions() -> None:
    assert PostStatus.DRAFT.can_transition_to(PostStatus.REVIEW)
    assert PostStatus.DRAFT.can_transition_to(PostStatus.PUBLISHED)
    assert PostStatus.DRAFT.can_transition_to(PostStatus.ARCHIVED)

    assert PostStatus.REVIEW.can_transition_to(PostStatus.DRAFT)
    assert PostStatus.REVIEW.can_transition_to(PostStatus.PUBLISHED)
    assert PostStatus.REVIEW.can_transition_to(PostStatus.ARCHIVED)

    assert PostStatus.PUBLISHED.can_transition_to(PostStatus.DRAFT)
    assert PostStatus.PUBLISHED.can_transition_to(PostStatus.ARCHIVED)
    assert not PostStatus.PUBLISHED.can_transition_to(PostStatus.REVIEW)

    assert PostStatus.ARCHIVED.can_transition_to(PostStatus.DRAFT)
    assert not PostStatus.ARCHIVED.can_transition_to(PostStatus.PUBLISHED)
    assert not PostStatus.ARCHIVED.can_transition_to(PostStatus.REVIEW)


def test_blog_post_publish_invariants_and_transitions() -> None:
    now = datetime(2026, 11, 29, 12, 0, tzinfo=timezone.utc)

    # Cannot publish without title
    untitled = BlogPost(id="p1", slug="valid-slug", title="   ", status=PostStatus.DRAFT)
    with pytest.raises(ValidationDomainError):
        untitled.transition_to(PostStatus.PUBLISHED, now=now)

    # Cannot publish without valid slug
    no_slug = BlogPost(id="p2", slug="", title="Valid Title", status=PostStatus.DRAFT)
    with pytest.raises(ValidationDomainError):
        no_slug.transition_to(PostStatus.PUBLISHED, now=now)

    bad_slug = BlogPost(id="p3", slug="Invalid Slug!", title="Valid Title", status=PostStatus.DRAFT)
    with pytest.raises(ValidationDomainError):
        bad_slug.transition_to(PostStatus.PUBLISHED, now=now)

    # Cannot instantiate directly as published without title/slug
    with pytest.raises(ValidationDomainError):
        BlogPost(id="p4", slug="", title="No Slug", status=PostStatus.PUBLISHED)

    # Valid transition from draft -> review -> published sets published_at
    post = BlogPost(
        id="p5",
        slug="valid-post",
        title="Valid Post",
        blocks=[ContentBlock(id="b1", type="paragraph", text="Hola mundo técnico.")],
        status=PostStatus.DRAFT,
    )
    post.transition_to(PostStatus.REVIEW, now=now)
    assert post.status == PostStatus.REVIEW
    assert post.published_at is None

    post.transition_to(PostStatus.PUBLISHED, now=now)
    assert post.status == PostStatus.PUBLISHED
    assert post.published_at == now

    # Disallowed transition published -> review
    with pytest.raises(ValidationDomainError):
        post.transition_to(PostStatus.REVIEW, now=now)

    # Valid published -> archived -> draft, invalid archived -> published
    post.transition_to(PostStatus.ARCHIVED, now=now)
    assert post.status == PostStatus.ARCHIVED
    with pytest.raises(ValidationDomainError):
        post.transition_to(PostStatus.PUBLISHED, now=now)
    post.transition_to(PostStatus.DRAFT, now=now)
    assert post.status == PostStatus.DRAFT


def test_blog_post_reading_time_calculation() -> None:
    words_450 = " ".join(["palabra"] * 450)
    post_from_blocks = BlogPost(
        id="p-rt-1",
        slug="reading-time-blocks",
        title="Reading time from blocks",
        blocks=[
            ContentBlock(id="b1", type="h2", text="Sección uno"),
            ContentBlock(id="b2", type="paragraph", text=words_450),
            ContentBlock(id="b3", type="list", ordered=False, items=["item uno", "item dos"]),
        ],
    )
    # 456 words / 200 wpm => ceil(2.28) = 3 min
    assert post_from_blocks.calculate_reading_time_min() == 3
    assert post_from_blocks.reading_time_min == 3

    post_from_markdown = BlogPost(
        id="p-rt-2",
        slug="reading-time-md",
        title="Reading time from markdown",
        content_markdown=" ".join(["word"] * 201),
    )
    assert post_from_markdown.calculate_reading_time_min() == 2

    empty_post = BlogPost(id="p-rt-3", slug="empty", title="Short")
    assert empty_post.calculate_reading_time_min() == 1


def test_content_block_validation() -> None:
    block = ContentBlock(
        id="b1",
        type="callout",
        variant="violet",
        title="Nota",
        text="Detalle importante",
    )
    assert block.variant == "violet"

    with pytest.raises(ValidationDomainError):
        ContentBlock(id="b2", type="unknown_block", text="oops")

    with pytest.raises(ValidationDomainError):
        ContentBlock(id="b3", type="callout", variant="neon-green", text="oops")


def test_user_and_portfolio_entities() -> None:
    user = User(
        id="u1",
        email="emmanuel@example.com",
        username="emmanuel",
        display_name="Emmanuel Urbina",
        password_hash="pbkdf2:sha256:...",
        role=UserRole.ADMIN,
    )
    assert user.role == UserRole.ADMIN
    assert user.is_active is True

    with pytest.raises(ValidationDomainError):
        User(id="u2", email="not-an-email", username="emma")

    profile = LandingProfile(
        eyebrow="INGENIERÍA DE SOFTWARE",
        hero_title="Construyo",
        hero_accent="lo que sigue.",
        email="emmanuel@example.com",
    )
    skill = SkillItem(id="s1", name="Python", category_label="AI", sort_order=1)
    project = ProjectItem(
        id="pr1",
        slug="naskob",
        title="NasKob",
        stack_tags=["Python", "FastAPI"],
        repo_links=[{"label": "GitHub", "url": "https://github.com/example/naskob"}],
        featured=True,
    )
    event = EventItem(id="ev1", slug="nasa-space-apps-2026", title="NASA Space Apps 2026")
    cred = CredentialItem(id="cr1", year="2026", title="AWS Cloud Foundations", issuer="AWS")

    assert profile.hero_title == "Construyo"
    assert skill.visible is True
    assert project.slug == "naskob"
    assert event.slug == "nasa-space-apps-2026"
    assert cred.year == "2026"


def test_media_asset_validation_rules() -> None:
    validate_media_upload("photo.webp", "image/webp", 1024)
    asset = MediaAsset(
        id="m1",
        filename="abc123.png",
        original_name="diagram.png",
        mime_type="image/png",
        size_bytes=5 * 1024 * 1024,
        storage_key="uploads/abc123.png",
        public_url="/media/uploads/abc123.png",
    )
    assert asset.size_bytes == 5 * 1024 * 1024

    # Exceeds 5 MB
    with pytest.raises(MediaRejectedError):
        validate_media_upload("big.png", "image/png", 5 * 1024 * 1024 + 1)

    # Zero bytes
    with pytest.raises(MediaRejectedError):
        validate_media_upload("empty.png", "image/png", 0)

    # Disallowed MIME type
    with pytest.raises(MediaRejectedError):
        validate_media_upload("script.html", "text/html", 256)

    with pytest.raises(MediaRejectedError):
        validate_media_upload("vector.svg", "image/svg+xml", 256)

    # Mismatched extension vs MIME
    with pytest.raises(MediaRejectedError):
        validate_media_upload("malware.exe", "image/png", 512)


def test_telemetry_and_metrics_dashboard_entities() -> None:
    evt = TelemetryEvent(
        id="t1",
        page_path="/blog/post.html",
        content_type="blog",
        content_slug="arquitectura-naskob-nasa-space-apps",
        visitor_hash="hash123",
        session_id="sess1",
        event_type="dwell",
        dwell_time_sec=42,
        is_bounce=False,
        referrer="https://github.com",
    )
    assert evt.dwell_time_sec == 42

    with pytest.raises(ValidationDomainError):
        TelemetryEvent(
            id="t2",
            page_path="/",
            content_type="unknown",
            content_slug="home",
            visitor_hash="h",
            session_id="s",
            event_type="pageview",
        )

    with pytest.raises(ValidationDomainError):
        TelemetryEvent(
            id="t3",
            page_path="/",
            content_type="landing",
            content_slug="home",
            visitor_hash="h",
            session_id="s",
            event_type="dwell",
            dwell_time_sec=-5,
        )

    dashboard = MetricsDashboard(
        period=MetricsPeriod.SEVEN_DAYS,
        total_views=120,
        unique_visitors=85,
        avg_dwell_sec=48.5,
        bounce_rate=0.31,
        daily_traffic=[DailyTrafficPoint(date="2026-11-29", views=20, unique_visitors=15, avg_dwell_sec=50.0)],
        section_breakdown=[SectionMetricBreakdown(content_type="blog", views=70, unique_visitors=50, avg_dwell_sec=62.0, bounce_rate=0.25)],
        top_content=[ContentMetricRow(content_type="blog", content_slug="naskob", title="NasKob", views=45, unique_visitors=33, avg_dwell_sec=75.0, bounce_rate=0.2)],
    )
    assert dashboard.period.days() == 7
    assert dashboard.total_views == 120
