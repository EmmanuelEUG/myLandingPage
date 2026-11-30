from __future__ import annotations

import ast
import csv
import io
from pathlib import Path
from typing import Any

import pytest

from application.ports import (
    LandingRepositoryPort,
    MediaRepositoryPort,
    MediaStoragePort,
    PasswordHasherPort,
    PostRepositoryPort,
    SnapshotExportPort,
    StoredMediaResult,
    TelemetryHasherPort,
    TelemetryRepositoryPort,
    TokenServicePort,
    UserRepositoryPort,
)
from application.use_cases import (
    CollectTelemetry,
    DeleteMediaAsset,
    DeletePost,
    DeleteSectionItem,
    ExportMetricsCsv,
    GetCurrentUser,
    GetEventBySlug,
    GetMetricsDashboard,
    GetProjectBySlug,
    GetPublicPortfolio,
    GetPublicPost,
    ListAdminPosts,
    ListMediaAssets,
    ListPublicPosts,
    LoginUser,
    RegisterUser,
    ReorderSectionItems,
    SyncStaticSnapshots,
    TransitionPostStatus,
    UpdateProfile,
    UploadMediaAsset,
    UpsertPost,
    UpsertSectionItem,
)
from domain.entities import (
    BlogPost,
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
)
from domain.errors import (
    ConflictError,
    ForbiddenError,
    MediaRejectedError,
    NotFoundError,
    UnauthorizedError,
    ValidationDomainError,
)
from domain.value_objects import MetricsPeriod

FORBIDDEN_APPLICATION_IMPORTS = {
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

ALLOWED_APPLICATION_STDLIB_IMPORTS = {
    "__future__",
    "csv",
    "dataclasses",
    "datetime",
    "io",
    "typing",
    "uuid",
}


class FakeUserRepository(UserRepositoryPort):
    def __init__(self) -> None:
        self.by_id: dict[str, User] = {}

    def get_by_email(self, email: str) -> User | None:
        normalized = email.strip().lower()
        for user in self.by_id.values():
            if user.email.lower() == normalized:
                return user
        return None

    def get_by_id(self, user_id: str) -> User | None:
        return self.by_id.get(user_id)

    def save(self, user: User) -> User:
        self.by_id[user.id] = user
        return user


class FakePasswordHasher(PasswordHasherPort):
    def hash_password(self, plain: str) -> str:
        return f"hashed::{plain}"

    def verify_password(self, plain: str, hashed: str) -> bool:
        return hashed == f"hashed::{plain}"


class FakeTokenService(TokenServicePort):
    def __init__(self) -> None:
        self.tokens: dict[str, dict[str, Any]] = {}

    def create_token(self, subject: str, role: str) -> str:
        token = f"tok-{subject}-{role}"
        self.tokens[token] = {"sub": subject, "role": role}
        return token

    def decode_token(self, token: str) -> dict[str, Any]:
        if token not in self.tokens:
            raise UnauthorizedError("Invalid or expired token.")
        return dict(self.tokens[token])


class FakePostRepository(PostRepositoryPort):
    def __init__(self) -> None:
        self.posts: dict[str, BlogPost] = {}

    def list_published(self, limit: int = 20, offset: int = 0) -> list[BlogPost]:
        published = [p for p in self.posts.values() if p.status == PostStatus.PUBLISHED]
        published.sort(
            key=lambda p: (p.published_at or p.created_at).timestamp(),
            reverse=True,
        )
        return published[offset : offset + limit]

    def list_all(
        self, limit: int = 50, offset: int = 0, status: str | None = None
    ) -> list[BlogPost]:
        items = list(self.posts.values())
        if status is not None:
            items = [p for p in items if p.status.value == status]
        items.sort(key=lambda p: p.created_at.timestamp(), reverse=True)
        return items[offset : offset + limit]

    def get_by_slug(self, slug: str) -> BlogPost | None:
        for post in self.posts.values():
            if post.slug == slug:
                return post
        return None

    def get_by_id(self, post_id: str) -> BlogPost | None:
        return self.posts.get(post_id)

    def save(self, post: BlogPost) -> BlogPost:
        self.posts[post.id] = post
        return post

    def delete(self, post_id: str) -> None:
        self.posts.pop(post_id, None)

    def count_published(self) -> int:
        return sum(1 for p in self.posts.values() if p.status == PostStatus.PUBLISHED)


class FakeLandingRepository(LandingRepositoryPort):
    def __init__(self) -> None:
        self.profile: LandingProfile | None = None
        self.skills: dict[str, SkillItem] = {}
        self.projects: dict[str, ProjectItem] = {}
        self.events: dict[str, EventItem] = {}
        self.credentials: dict[str, CredentialItem] = {}

    def get_profile(self) -> LandingProfile | None:
        return self.profile

    def save_profile(self, profile: LandingProfile) -> LandingProfile:
        self.profile = profile
        return profile

    def list_skills(self) -> list[SkillItem]:
        return sorted(self.skills.values(), key=lambda x: x.sort_order)

    def save_skill(self, item: SkillItem) -> SkillItem:
        self.skills[item.id] = item
        return item

    def delete_skill(self, item_id: str) -> None:
        self.skills.pop(item_id, None)

    def reorder_skills(self, ordered_ids: list[str]) -> None:
        for idx, item_id in enumerate(ordered_ids, start=1):
            if item_id in self.skills:
                self.skills[item_id].sort_order = idx

    def list_projects(self) -> list[ProjectItem]:
        return sorted(self.projects.values(), key=lambda x: x.sort_order)

    def get_project_by_slug(self, slug: str) -> ProjectItem | None:
        return next((p for p in self.projects.values() if p.slug == slug), None)

    def save_project(self, item: ProjectItem) -> ProjectItem:
        self.projects[item.id] = item
        return item

    def delete_project(self, item_id: str) -> None:
        self.projects.pop(item_id, None)

    def reorder_projects(self, ordered_ids: list[str]) -> None:
        for idx, item_id in enumerate(ordered_ids, start=1):
            if item_id in self.projects:
                self.projects[item_id].sort_order = idx

    def list_events(self) -> list[EventItem]:
        return sorted(self.events.values(), key=lambda x: x.sort_order)

    def get_event_by_slug(self, slug: str) -> EventItem | None:
        return next((e for e in self.events.values() if e.slug == slug), None)

    def save_event(self, item: EventItem) -> EventItem:
        self.events[item.id] = item
        return item

    def delete_event(self, item_id: str) -> None:
        self.events.pop(item_id, None)

    def reorder_events(self, ordered_ids: list[str]) -> None:
        for idx, item_id in enumerate(ordered_ids, start=1):
            if item_id in self.events:
                self.events[item_id].sort_order = idx

    def list_credentials(self) -> list[CredentialItem]:
        return sorted(self.credentials.values(), key=lambda x: x.sort_order)

    def save_credential(self, item: CredentialItem) -> CredentialItem:
        self.credentials[item.id] = item
        return item

    def delete_credential(self, item_id: str) -> None:
        self.credentials.pop(item_id, None)

    def reorder_credentials(self, ordered_ids: list[str]) -> None:
        for idx, item_id in enumerate(ordered_ids, start=1):
            if item_id in self.credentials:
                self.credentials[item_id].sort_order = idx


class FakeMediaRepository(MediaRepositoryPort):
    def __init__(self) -> None:
        self.assets: dict[str, MediaAsset] = {}

    def save(self, asset: MediaAsset) -> MediaAsset:
        self.assets[asset.id] = asset
        return asset

    def list_all(self, limit: int = 50, offset: int = 0) -> list[MediaAsset]:
        items = list(self.assets.values())
        return items[offset : offset + limit]

    def get_by_id(self, asset_id: str) -> MediaAsset | None:
        return self.assets.get(asset_id)

    def delete(self, asset_id: str) -> None:
        self.assets.pop(asset_id, None)


class FakeMediaStorage(MediaStoragePort):
    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}
        self.deleted_keys: list[str] = []

    def store(self, filename: str, content: bytes, mime_type: str) -> StoredMediaResult:
        stored_name = f"stored-{filename}"
        key = f"uploads/{stored_name}"
        self.files[key] = content
        return StoredMediaResult(
            filename=stored_name,
            storage_key=key,
            public_url=f"/media/{key}",
        )

    def delete(self, storage_key: str) -> None:
        self.files.pop(storage_key, None)
        self.deleted_keys.append(storage_key)


class FakeTelemetryHasher(TelemetryHasherPort):
    def hash_visitor(self, raw_identifier: str) -> str:
        checksum = sum(ord(ch) for ch in raw_identifier)
        return f"anon-{checksum}-{len(raw_identifier)}"


class FakeTelemetryRepository(TelemetryRepositoryPort):
    def __init__(self) -> None:
        self.events: list[TelemetryEvent] = []
        self.last_dashboard_query: tuple[MetricsPeriod, str | None] | None = None
        self.last_csv_query: tuple[MetricsPeriod, str | None] | None = None
        self.csv_rows: list[dict[str, str | int | float | None]] = [
            {
                "content_type": "blog",
                "content_slug": "naskob-2026",
                "title": "NasKob 2026",
                "views": 120,
                "unique_visitors": 85,
                "avg_dwell_sec": 64.5,
                "bounce_rate": 0.22,
            }
        ]

    def record(self, event: TelemetryEvent) -> None:
        self.events.append(event)

    def get_dashboard(
        self, period: MetricsPeriod, scope: str | None = None
    ) -> MetricsDashboard:
        self.last_dashboard_query = (period, scope)
        return MetricsDashboard(
            period=period,
            total_views=120,
            unique_visitors=85,
            avg_dwell_sec=64.5,
            bounce_rate=0.22,
            daily_traffic=[
                DailyTrafficPoint(
                    date="2026-11-29", views=20, unique_visitors=15, avg_dwell_sec=50.0
                )
            ],
            section_breakdown=[
                SectionMetricBreakdown(
                    content_type=scope or "blog",
                    views=120,
                    unique_visitors=85,
                    avg_dwell_sec=64.5,
                    bounce_rate=0.22,
                )
            ],
            top_content=[
                ContentMetricRow(
                    content_type=scope or "blog",
                    content_slug="naskob-2026",
                    title="NasKob 2026",
                    views=120,
                    unique_visitors=85,
                    avg_dwell_sec=64.5,
                    bounce_rate=0.22,
                )
            ],
        )

    def export_csv_rows(
        self, period: MetricsPeriod, scope: str | None = None
    ) -> list[dict[str, str | int | float | None]]:
        self.last_csv_query = (period, scope)
        return list(self.csv_rows)


class FakeSnapshotExporter(SnapshotExportPort):
    def __init__(self) -> None:
        self.exported_portfolio: dict[str, Any] | None = None
        self.exported_posts: list[dict[str, Any]] | None = None

    def export_portfolio(self, payload: dict[str, Any]) -> str:
        self.exported_portfolio = payload
        return "data/portfolio.json"

    def export_blog_posts(self, posts: list[dict[str, Any]]) -> str:
        self.exported_posts = posts
        return "data/blog-posts.json"


def test_application_layer_has_zero_forbidden_imports() -> None:
    app_dir = Path(__file__).resolve().parents[2] / "src" / "application"
    py_files = sorted(app_dir.rglob("*.py"))
    assert py_files, "Expected Python modules in cms-api/src/application/"

    for file_path in py_files:
        tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=str(file_path))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    root_mod = alias.name.split(".")[0]
                    assert root_mod not in FORBIDDEN_APPLICATION_IMPORTS, (
                        f"Forbidden import '{alias.name}' in {file_path}"
                    )
                    assert (
                        root_mod in ALLOWED_APPLICATION_STDLIB_IMPORTS
                        or root_mod in {"domain", "application"}
                    ), f"Non-allowlisted import '{alias.name}' in {file_path}"
            elif isinstance(node, ast.ImportFrom):
                if node.level > 0:
                    continue
                assert node.module is not None
                root_mod = node.module.split(".")[0]
                assert root_mod not in FORBIDDEN_APPLICATION_IMPORTS, (
                    f"Forbidden import from '{node.module}' in {file_path}"
                )
                assert (
                    root_mod in ALLOWED_APPLICATION_STDLIB_IMPORTS
                    or root_mod in {"domain", "application"}
                ), f"Non-allowlisted import from '{node.module}' in {file_path}"


def test_register_user_raises_forbidden_when_registration_disabled() -> None:
    user_repo = FakeUserRepository()
    hasher = FakePasswordHasher()
    tokens = FakeTokenService()
    use_case = RegisterUser(user_repo, hasher, tokens, allow_registration=False)

    with pytest.raises(ForbiddenError):
        use_case.execute(
            email="emma@example.com",
            username="emma",
            password="strongpassword",
            display_name="Emma",
        )


def test_register_user_creates_user_and_rejects_duplicate_email() -> None:
    user_repo = FakeUserRepository()
    hasher = FakePasswordHasher()
    tokens = FakeTokenService()
    use_case = RegisterUser(user_repo, hasher, tokens, allow_registration=True)

    with pytest.raises(ValidationDomainError):
        use_case.execute(email="emma@example.com", username="emma", password="short")

    result = use_case.execute(
        email="  Emma@Example.com ",
        username="emma",
        password="supersecretpassword",
        display_name="Emma",
    )
    assert result["token_type"] == "bearer"
    assert result["access_token"].startswith("tok-")
    user = result["user"]
    assert user.email == "emma@example.com"
    assert user.role == UserRole.EDITOR
    assert user.password_hash == "hashed::supersecretpassword"

    with pytest.raises(ConflictError):
        use_case.execute(
            email="EMMA@example.com",
            username="emma2",
            password="supersecretpassword",
        )


def test_login_user_success_and_wrong_password_raises_unauthorized() -> None:
    user_repo = FakeUserRepository()
    hasher = FakePasswordHasher()
    tokens = FakeTokenService()
    user = User(
        id="user-1",
        email="admin@example.com",
        username="admin",
        display_name="Admin",
        password_hash=hasher.hash_password("correct-horse"),
        role=UserRole.ADMIN,
    )
    user_repo.save(user)

    login = LoginUser(user_repo, hasher, tokens)
    res = login.execute(" ADMIN@example.com ", "correct-horse")
    assert res["token_type"] == "bearer"
    assert res["user"].id == "user-1"
    assert res["access_token"] == "tok-user-1-admin"

    with pytest.raises(UnauthorizedError):
        login.execute("admin@example.com", "wrong-password")

    with pytest.raises(UnauthorizedError):
        login.execute("nobody@example.com", "correct-horse")

    user.is_active = False
    with pytest.raises(UnauthorizedError):
        login.execute("admin@example.com", "correct-horse")


def test_get_current_user_invalid_or_missing_subject_raises_unauthorized() -> None:
    user_repo = FakeUserRepository()
    tokens = FakeTokenService()
    user = User(id="u-active", email="a@example.com", username="active")
    inactive = User(
        id="u-inactive", email="b@example.com", username="inactive", is_active=False
    )
    user_repo.save(user)
    user_repo.save(inactive)

    get_current = GetCurrentUser(user_repo, tokens)
    valid_tok = tokens.create_token("u-active", "editor")
    assert get_current.execute(valid_tok).id == "u-active"

    with pytest.raises(UnauthorizedError):
        get_current.execute("")

    with pytest.raises(UnauthorizedError):
        get_current.execute("   ")

    with pytest.raises(UnauthorizedError):
        get_current.execute("nonexistent-token")

    tokens.tokens["missing-sub"] = {"role": "editor"}
    with pytest.raises(UnauthorizedError):
        get_current.execute("missing-sub")

    tokens.tokens["missing-user"] = {"sub": "does-not-exist", "role": "editor"}
    with pytest.raises(UnauthorizedError):
        get_current.execute("missing-user")

    inactive_tok = tokens.create_token("u-inactive", "editor")
    with pytest.raises(UnauthorizedError):
        get_current.execute(inactive_tok)


def test_upsert_post_creates_with_generated_slug_and_rejects_duplicate_slug() -> None:
    post_repo = FakePostRepository()
    upsert = UpsertPost(post_repo)

    created = upsert.execute(
        {
            "title": "Cómo diseñamos NasKob 2026!",
            "excerpt": "Resumen técnico",
            "blocks": [
                {"type": "h2", "text": "Intro"},
                {"type": "paragraph", "text": " ".join(["palabra"] * 250)},
            ],
            "tags": ["Python", "NASA"],
        }
    )
    assert created.slug == "como-disenamos-naskob-2026"
    assert created.status == PostStatus.DRAFT
    assert created.reading_time_min == 2
    assert len(created.blocks) == 2

    with pytest.raises(ConflictError):
        upsert.execute(
            {
                "title": "Otro Título",
                "slug": "como-disenamos-naskob-2026",
            }
        )

    updated = upsert.execute(
        {
            "title": "Título Actualizado",
            "category": "Backend",
            "excerpt": None,
            "blocks": [{"type": "paragraph", "text": " ".join(["palabra"] * 450)}],
        },
        post_id=created.id,
    )
    assert updated.id == created.id
    assert updated.slug == "como-disenamos-naskob-2026"
    assert updated.title == "Título Actualizado"
    assert updated.category == "Backend"
    assert updated.excerpt == "Resumen técnico"
    assert updated.reading_time_min == 3

    with pytest.raises(NotFoundError):
        upsert.execute({"title": "Missing"}, post_id="does-not-exist")


def test_post_editorial_lifecycle_draft_review_published_archived() -> None:
    post_repo = FakePostRepository()
    upsert = UpsertPost(post_repo)
    transition = TransitionPostStatus(post_repo)

    post = upsert.execute({"title": "Hexagonal FastAPI", "content_markdown": "Texto."})
    assert post.status == PostStatus.DRAFT

    in_review = transition.execute(post.id, "review")
    assert in_review.status == PostStatus.REVIEW
    assert in_review.published_at is None

    published = transition.execute(post.id, "published")
    assert published.status == PostStatus.PUBLISHED
    assert published.published_at is not None

    with pytest.raises(ValidationDomainError):
        transition.execute(post.id, "review")

    archived = transition.execute(post.id, "archived")
    assert archived.status == PostStatus.ARCHIVED

    with pytest.raises(ValidationDomainError):
        transition.execute(post.id, "published")

    with pytest.raises(ValidationDomainError):
        transition.execute(post.id, "bogus-status")

    back_to_draft = transition.execute(post.id, "draft")
    assert back_to_draft.status == PostStatus.DRAFT


def test_get_public_post_hides_draft_and_delete_missing_raises_not_found() -> None:
    post_repo = FakePostRepository()
    upsert = UpsertPost(post_repo)
    transition = TransitionPostStatus(post_repo)
    get_public = GetPublicPost(post_repo)
    list_public = ListPublicPosts(post_repo)
    list_admin = ListAdminPosts(post_repo)
    delete_post = DeletePost(post_repo)

    draft = upsert.execute({"title": "Borrador Secreto"})
    pub = upsert.execute({"title": "Artículo Público"})
    transition.execute(pub.id, "published")

    with pytest.raises(NotFoundError):
        get_public.execute(draft.slug)

    assert get_public.execute(pub.slug).id == pub.id
    assert [p.id for p in list_public.execute()] == [pub.id]
    assert len(list_admin.execute()) == 2
    assert [p.id for p in list_admin.execute(status="draft")] == [draft.id]

    delete_post.execute(draft.id)
    assert len(list_admin.execute()) == 1

    with pytest.raises(NotFoundError):
        delete_post.execute("missing-id")


def test_landing_crud_reorder_and_get_public_portfolio() -> None:
    landing_repo = FakeLandingRepository()
    post_repo = FakePostRepository()

    UpdateProfile(landing_repo).execute(
        {"hero_title": "Construyo", "hero_accent": "lo que sigue."}
    )

    upsert_item = UpsertSectionItem(landing_repo)
    s1 = upsert_item.execute("skills", {"name": "Python", "sort_order": 1, "visible": True})
    s2 = upsert_item.execute("skills", {"name": "Rust", "sort_order": 2, "visible": True})
    s3 = upsert_item.execute("skills", {"name": "Secret", "sort_order": 3, "visible": False})

    ReorderSectionItems(landing_repo).execute("skills", [s2.id, s1.id, s3.id])
    DeleteSectionItem(landing_repo).execute("skills", s3.id)

    p1 = upsert_item.execute("projects", {"title": "NasKob", "visible": True})
    p_hidden = upsert_item.execute("projects", {"title": "Stealth Project", "visible": False})
    e1 = upsert_item.execute("events", {"title": "NASA Space Apps 2026", "visible": True})
    e_hidden = upsert_item.execute("events", {"title": "Hidden Event", "visible": False})
    c1 = upsert_item.execute("credentials", {"year": "2026", "title": "AWS Cloud", "visible": True})

    upsert_post = UpsertPost(post_repo)
    transition = TransitionPostStatus(post_repo)
    for i in range(4):
        post = upsert_post.execute({"title": f"Post {i}"})
        transition.execute(post.id, "published")

    portfolio = GetPublicPortfolio(landing_repo, post_repo).execute(include_hidden=False)
    assert portfolio["profile"]["hero_title"] == "Construyo"
    assert [s["name"] for s in portfolio["skills"]] == ["Rust", "Python"]
    assert [p["slug"] for p in portfolio["projects"]] == [p1.slug]
    assert [e["slug"] for e in portfolio["events"]] == [e1.slug]
    assert [c["id"] for c in portfolio["credentials"]] == [c1.id]
    assert len(portfolio["recent_posts"]) == 3
    assert all(isinstance(p["published_at"], str) for p in portfolio["recent_posts"])

    assert GetProjectBySlug(landing_repo).execute(p1.slug).id == p1.id
    with pytest.raises(NotFoundError):
        GetProjectBySlug(landing_repo).execute(p_hidden.slug)
    assert GetEventBySlug(landing_repo).execute(e1.slug).id == e1.id
    with pytest.raises(NotFoundError):
        GetEventBySlug(landing_repo).execute(e_hidden.slug)

    with pytest.raises(ValidationDomainError):
        upsert_item.execute("unknown_section", {"title": "Nope"})

    with pytest.raises(ConflictError):
        upsert_item.execute("projects", {"title": "Duplicate", "slug": p1.slug})

    with pytest.raises(ConflictError):
        upsert_item.execute("events", {"title": "Duplicate", "slug": e1.slug})

    for bad_order in (True, "not-an-int", 1.5):
        with pytest.raises(ValidationDomainError):
            upsert_item.execute("skills", {"name": "Go", "sort_order": bad_order})

    profile = UpdateProfile(landing_repo).execute(
        {"hero_title": None, "hero_accent": "Actualizado."}
    )
    assert profile.hero_title == "Construyo"
    assert profile.hero_accent == "Actualizado."


def test_sync_static_snapshots_exports_portfolio_and_posts() -> None:
    landing_repo = FakeLandingRepository()
    post_repo = FakePostRepository()
    exporter = FakeSnapshotExporter()

    UpdateProfile(landing_repo).execute({"hero_title": "Emmanuel"})
    post = UpsertPost(post_repo).execute({"title": "Snapshot Post", "content_markdown": "Hola"})
    TransitionPostStatus(post_repo).execute(post.id, "published")
    UpsertPost(post_repo).execute({"title": "Draft Excluded"})

    result = SyncStaticSnapshots(landing_repo, post_repo, exporter).execute()
    assert result == {
        "portfolio_snapshot": "data/portfolio.json",
        "blog_posts_snapshot": "data/blog-posts.json",
    }
    assert exporter.exported_portfolio is not None
    assert exporter.exported_portfolio["profile"]["hero_title"] == "Emmanuel"
    assert exporter.exported_posts is not None
    assert len(exporter.exported_posts) == 1
    assert exporter.exported_posts[0]["slug"] == "snapshot-post"


def test_upload_media_asset_success_and_delete_cleanup() -> None:
    media_repo = FakeMediaRepository()
    media_storage = FakeMediaStorage()

    uploaded = UploadMediaAsset(media_repo, media_storage).execute(
        filename="architecture.png",
        content=b"\x89PNG\r\n\x1a\nfake-png-data",
        mime_type="image/png",
    )
    assert uploaded.original_name == "architecture.png"
    assert uploaded.mime_type == "image/png"
    assert uploaded.storage_key in media_storage.files
    assert len(ListMediaAssets(media_repo).execute()) == 1

    DeleteMediaAsset(media_repo, media_storage).execute(uploaded.id)
    assert uploaded.storage_key not in media_storage.files
    assert uploaded.storage_key in media_storage.deleted_keys
    assert len(ListMediaAssets(media_repo).execute()) == 0

    with pytest.raises(NotFoundError):
        DeleteMediaAsset(media_repo, media_storage).execute(uploaded.id)


def test_upload_media_asset_rejects_invalid_mime_extension_or_oversized() -> None:
    media_repo = FakeMediaRepository()
    media_storage = FakeMediaStorage()
    upload = UploadMediaAsset(media_repo, media_storage)

    with pytest.raises(MediaRejectedError):
        upload.execute("vector.svg", b"<svg></svg>", "image/svg+xml")

    with pytest.raises(MediaRejectedError):
        upload.execute("malware.exe", b"MZ", "image/png")

    with pytest.raises(MediaRejectedError):
        upload.execute("huge.png", b"x" * (5 * 1024 * 1024 + 1), "image/png")

    assert len(media_repo.assets) == 0
    assert len(media_storage.files) == 0


def test_collect_telemetry_hashes_visitor_and_rejects_invalid_type() -> None:
    telemetry_repo = FakeTelemetryRepository()
    telemetry_hasher = FakeTelemetryHasher()
    collect = CollectTelemetry(telemetry_repo, telemetry_hasher)

    collect.execute(
        {
            "page_path": "/blog/naskob",
            "content_type": "blog",
            "content_slug": "naskob",
            "session_id": "sess-1",
            "event_type": "dwell",
            "dwell_time_sec": 35,
            "is_bounce": False,
            "referrer": "https://github.com",
        },
        visitor_raw="192.168.1.42|Mozilla",
    )
    assert len(telemetry_repo.events) == 1
    recorded = telemetry_repo.events[0]
    assert recorded.visitor_hash == telemetry_hasher.hash_visitor("192.168.1.42|Mozilla")
    assert "192.168.1.42" not in recorded.visitor_hash
    assert recorded.visitor_hash != "192.168.1.42|Mozilla"
    assert recorded.dwell_time_sec == 35

    with pytest.raises(ValidationDomainError):
        collect.execute(
            {
                "page_path": "/invalid",
                "content_type": "invalid_type",
                "content_slug": "x",
                "session_id": "sess-2",
                "event_type": "pageview",
            },
            visitor_raw="ip",
        )

    for bad_dwell in (True, False, "42", 12.5):
        with pytest.raises(ValidationDomainError):
            collect.execute(
                {
                    "page_path": "/blog/naskob",
                    "content_type": "blog",
                    "content_slug": "naskob",
                    "session_id": "sess-3",
                    "event_type": "dwell",
                    "dwell_time_sec": bad_dwell,
                },
                visitor_raw="ip",
            )


def test_get_metrics_dashboard_and_export_csv_with_scope_and_period() -> None:
    telemetry_repo = FakeTelemetryRepository()
    get_dashboard = GetMetricsDashboard(telemetry_repo)
    export_csv = ExportMetricsCsv(telemetry_repo)

    dashboard = get_dashboard.execute(period="7d", scope="blog")
    assert dashboard.period == MetricsPeriod.SEVEN_DAYS
    assert telemetry_repo.last_dashboard_query == (MetricsPeriod.SEVEN_DAYS, "blog")

    get_dashboard.execute(period="30d", scope="all")
    assert telemetry_repo.last_dashboard_query == (MetricsPeriod.THIRTY_DAYS, None)

    with pytest.raises(ValidationDomainError):
        get_dashboard.execute(period="999d", scope="blog")

    with pytest.raises(ValidationDomainError):
        get_dashboard.execute(period="30d", scope="invalid-scope")

    csv_text = export_csv.execute(period="14d", scope="blog")
    assert telemetry_repo.last_csv_query == (MetricsPeriod.FOURTEEN_DAYS, "blog")

    reader = csv.DictReader(io.StringIO(csv_text))
    assert reader.fieldnames == [
        "content_type",
        "content_slug",
        "title",
        "views",
        "unique_visitors",
        "avg_dwell_sec",
        "bounce_rate",
    ]
    rows = list(reader)
    assert len(rows) == 1
    assert rows[0]["content_slug"] == "naskob-2026"
    assert rows[0]["views"] == "120"


def test_export_metrics_csv_neutralizes_formula_injection_preserving_numbers() -> None:
    telemetry_repo = FakeTelemetryRepository()
    telemetry_repo.csv_rows = [
        {
            "content_type": "blog",
            "content_slug": "=CMD|'/C calc'!A0",
            "title": "+SUM(A1:A2)",
            "views": 120,
            "unique_visitors": 85,
            "avg_dwell_sec": 0.35,
            "bounce_rate": 0.22,
        },
        {
            "content_type": "project",
            "content_slug": "@SUM(1+1)",
            "title": "-1+1",
            "views": 10,
            "unique_visitors": 9,
            "avg_dwell_sec": 42.0,
            "bounce_rate": 0.1,
        },
        {
            "content_type": "event",
            "content_slug": "  =HYPERLINK(\"http://evil\")",
            "title": "\t=1+1",
            "views": 5,
            "unique_visitors": 4,
            "avg_dwell_sec": 12.5,
            "bounce_rate": 0.0,
        },
    ]

    csv_text = ExportMetricsCsv(telemetry_repo).execute(period="30d", scope="all")
    rows = list(csv.DictReader(io.StringIO(csv_text)))
    assert len(rows) == 3

    assert rows[0]["content_slug"] == "'=CMD|'/C calc'!A0"
    assert rows[0]["title"] == "'+SUM(A1:A2)"
    assert rows[0]["views"] == "120"
    assert rows[0]["avg_dwell_sec"] == "0.35"

    assert rows[1]["content_slug"] == "'@SUM(1+1)"
    assert rows[1]["title"] == "'-1+1"

    assert rows[2]["content_slug"] == "'  =HYPERLINK(\"http://evil\")"
    assert rows[2]["title"] == "'\t=1+1"

    # Numeric fields must not be formula-prefixed or wrapped with leading apostrophe
    assert ",120,85,0.35,0.22" in csv_text


def test_change_password_validates_current_password_and_updates_hash() -> None:
    from application.use_cases.auth import ChangePassword

    user_repo = FakeUserRepository()
    hasher = FakePasswordHasher()
    tokens = FakeTokenService()
    saved = user_repo.save(
        User(
            id="u1",
            email="admin@example.com",
            username="admin",
            password_hash=hasher.hash_password("oldpassword123"),
            role=UserRole.ADMIN,
        )
    )

    uc = ChangePassword(user_repo=user_repo, password_hasher=hasher)

    with pytest.raises(UnauthorizedError):
        uc.execute(saved, "wrongpass", "newpassword123")

    with pytest.raises(ValidationDomainError):
        uc.execute(saved, "oldpassword123", "short")

    with pytest.raises(ValidationDomainError):
        uc.execute(saved, "oldpassword123", "oldpassword123")

    uc.execute(saved, "oldpassword123", "newpassword123")

    with pytest.raises(UnauthorizedError):
        LoginUser(user_repo, hasher, tokens).execute("admin@example.com", "oldpassword123")

    auth = LoginUser(user_repo, hasher, tokens).execute("admin@example.com", "newpassword123")
    assert auth["user"].id == "u1"
