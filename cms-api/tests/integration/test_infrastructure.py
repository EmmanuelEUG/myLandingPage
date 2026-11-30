from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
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
    TelemetryHasherPort,
    TelemetryRepositoryPort,
    TokenServicePort,
    UserRepositoryPort,
)
from domain.entities import (
    BlogPost,
    ContentBlock,
    CredentialItem,
    EventItem,
    LandingProfile,
    MediaAsset,
    PostStatus,
    ProjectItem,
    SkillItem,
    TelemetryEvent,
    User,
    UserRole,
)
from domain.errors import (
    ConflictError,
    MediaRejectedError,
    UnauthorizedError,
    ValidationDomainError,
)
from domain.value_objects import MetricsPeriod
from infrastructure.config import CmsSettings
from infrastructure.db.session import build_engine_and_session, init_db
from infrastructure.repositories.sqlalchemy_repositories import (
    SqlAlchemyLandingRepository,
    SqlAlchemyMediaRepository,
    SqlAlchemyPostRepository,
    SqlAlchemyTelemetryRepository,
    SqlAlchemyUserRepository,
)
from infrastructure.security.auth_services import (
    JwtTokenService,
    Pbkdf2PasswordHasher,
    SaltedSha256TelemetryHasher,
)
from infrastructure.seed.bootstrap_seed import bootstrap_seed
from infrastructure.snapshot.json_exporter import FilesystemSnapshotExporter
from infrastructure.storage.media_storage import (
    LocalMediaStorageAdapter,
    S3MediaStorageAdapter,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
REAL_DATA_DIR = REPO_ROOT / "data"

VALID_PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00"
    b"\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)
VALID_JPEG_BYTES = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
VALID_GIF_BYTES = b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;"
VALID_WEBP_BYTES = b"RIFF\x1a\x00\x00\x00WEBPVP8 \x0e\x00\x00\x00\x30\x01\x00\x9d\x01\x2a\x01\x00\x01\x00\x02\x00\x34\x25\xa4\x00"


def _make_sqlite_repos(tmp_path: Path):
    db_path = tmp_path / "nested" / "cms_test.db"
    engine, session_factory = build_engine_and_session(f"sqlite:///{db_path}")
    init_db(engine)
    return (
        engine,
        session_factory,
        SqlAlchemyUserRepository(session_factory),
        SqlAlchemyPostRepository(session_factory),
        SqlAlchemyLandingRepository(session_factory),
        SqlAlchemyMediaRepository(session_factory),
        SqlAlchemyTelemetryRepository(session_factory),
    )


def test_sqlite_schema_creation_and_idempotent_seed(tmp_path: Path) -> None:
    (
        engine,
        _sf,
        user_repo,
        post_repo,
        landing_repo,
        media_repo,
        telemetry_repo,
    ) = _make_sqlite_repos(tmp_path)

    assert isinstance(user_repo, UserRepositoryPort)
    assert isinstance(post_repo, PostRepositoryPort)
    assert isinstance(landing_repo, LandingRepositoryPort)
    assert isinstance(media_repo, MediaRepositoryPort)
    assert isinstance(telemetry_repo, TelemetryRepositoryPort)

    settings = CmsSettings(
        database_url=f"sqlite:///{tmp_path / 'nested' / 'cms_test.db'}",
        admin_email="admin@example.com",
        admin_username="emmanuel",
        admin_display_name="Emmanuel Urbina Guerrero",
        admin_password="super-secret-admin-pass",
        data_dir=str(REAL_DATA_DIR),
    )
    assert settings.cors_origin_list() == [
        "http://127.0.0.1:5500",
        "http://localhost:5173",
    ]
    assert settings.resolve_data_dir() == REAL_DATA_DIR.resolve()

    hasher = Pbkdf2PasswordHasher(iterations=100_000)
    first_counts = bootstrap_seed(
        settings=settings,
        user_repo=user_repo,
        post_repo=post_repo,
        landing_repo=landing_repo,
        password_hasher=hasher,
        data_dir=REAL_DATA_DIR,
    )

    assert first_counts == {
        "users": 1,
        "profile": 1,
        "skills": 7,
        "projects": 12,
        "events": 3,
        "credentials": 8,
        "posts": 3,
    }

    admin = user_repo.get_by_email("admin@example.com")
    assert admin is not None
    assert admin.role == UserRole.ADMIN
    assert admin.created_at.tzinfo == timezone.utc
    assert hasher.verify_password("super-secret-admin-pass", admin.password_hash)

    skills = landing_repo.list_skills()
    assert len(skills) == 7
    assert any(s.name == "Kotlin" for s in skills)

    projects = landing_repo.list_projects()
    assert len(projects) == 12
    naskob = landing_repo.get_project_by_slug("naskob")
    assert naskob is not None
    assert naskob.art_theme == "naskob"
    assert len(naskob.repo_links) == 2

    events = landing_repo.list_events()
    assert len(events) == 3
    assert any("NASA Space Apps Challenge 2026" in e.title for e in events)

    credentials = landing_repo.list_credentials()
    assert len(credentials) == 8

    posts = post_repo.list_published(limit=10, offset=0)
    assert len(posts) == 3
    assert post_repo.count_published() == 3

    naskob_post = post_repo.get_by_slug("arquitectura-naskob-nasa-space-apps")
    assert naskob_post is not None
    assert naskob_post.status == PostStatus.PUBLISHED
    assert naskob_post.published_at is not None
    assert naskob_post.published_at.tzinfo == timezone.utc
    assert naskob_post.created_at.tzinfo == timezone.utc
    callout_blocks = [b for b in naskob_post.blocks if b.type == "callout"]
    quote_blocks = [b for b in naskob_post.blocks if b.type == "quote"]
    assert callout_blocks[0].variant == "pink"
    assert quote_blocks[0].cite == "Equipo NasKob · Chiapas 2026"

    # Mutate an existing record before second seed to confirm preservation
    naskob_post.title = "NasKob Custom Title"
    post_repo.save(naskob_post)

    second_counts = bootstrap_seed(
        settings=settings,
        user_repo=user_repo,
        post_repo=post_repo,
        landing_repo=landing_repo,
        password_hasher=hasher,
        data_dir=REAL_DATA_DIR,
    )
    assert second_counts == {
        "users": 0,
        "profile": 0,
        "skills": 0,
        "projects": 0,
        "events": 0,
        "credentials": 0,
        "posts": 0,
    }
    assert len(landing_repo.list_skills()) == 7
    assert len(landing_repo.list_projects()) == 12
    assert len(landing_repo.list_events()) == 3
    assert len(landing_repo.list_credentials()) == 8
    assert post_repo.count_published() == 3
    preserved = post_repo.get_by_slug("arquitectura-naskob-nasa-space-apps")
    assert preserved is not None
    assert preserved.title == "NasKob Custom Title"

    engine.dispose()


def test_sqlalchemy_post_and_landing_roundtrip_and_reorder(tmp_path: Path) -> None:
    db_file = tmp_path / "roundtrip.db"
    engine1, sf1 = build_engine_and_session(f"sqlite:///{db_file}")
    init_db(engine1)

    user_repo1 = SqlAlchemyUserRepository(sf1)
    post_repo1 = SqlAlchemyPostRepository(sf1)
    landing_repo1 = SqlAlchemyLandingRepository(sf1)
    media_repo1 = SqlAlchemyMediaRepository(sf1)

    u1 = User(
        id="u-1",
        email="alice@example.com",
        username="alice",
        display_name="Alice",
        password_hash="hashed",
        role=UserRole.EDITOR,
    )
    user_repo1.save(u1)

    # Duplicate email raises ConflictError
    with pytest.raises(ConflictError):
        user_repo1.save(
            User(
                id="u-2",
                email="alice@example.com",
                username="alice2",
                password_hash="hashed",
            )
        )

    p1 = BlogPost(
        id="post-1",
        slug="first-post",
        title="First Post",
        excerpt="Excerpt",
        content_markdown="Hello world",
        blocks=[ContentBlock(id="b1", type="paragraph", text="Hello world")],
        tags=["python", "sqlalchemy"],
        status=PostStatus.PUBLISHED,
        published_at=datetime.now(timezone.utc),
    )
    post_repo1.save(p1)

    with pytest.raises(ConflictError):
        post_repo1.save(
            BlogPost(
                id="post-2",
                slug="first-post",
                title="Duplicate Slug",
            )
        )

    landing_repo1.save_profile(LandingProfile(eyebrow="DEV", hero_title="Hi"))
    s1 = landing_repo1.save_skill(SkillItem(id="s1", name="Python", sort_order=1))
    s2 = landing_repo1.save_skill(SkillItem(id="s2", name="Kotlin", sort_order=2))
    s3 = landing_repo1.save_skill(SkillItem(id="s3", name="Rust", sort_order=3))
    landing_repo1.reorder_skills([s3.id, s1.id])

    pr1 = landing_repo1.save_project(
        ProjectItem(id="p1", slug="alpha", title="Alpha", sort_order=1)
    )
    pr2 = landing_repo1.save_project(
        ProjectItem(id="p2", slug="beta", title="Beta", sort_order=2)
    )
    landing_repo1.reorder_projects([pr2.id, pr1.id])

    e1 = landing_repo1.save_event(EventItem(id="e1", slug="ev-one", title="Ev 1", sort_order=1))
    e2 = landing_repo1.save_event(EventItem(id="e2", slug="ev-two", title="Ev 2", sort_order=2))
    landing_repo1.reorder_events([e2.id, e1.id])

    c1 = landing_repo1.save_credential(CredentialItem(id="c1", year="2025", title="Cred 1", sort_order=1))
    c2 = landing_repo1.save_credential(CredentialItem(id="c2", year="2026", title="Cred 2", sort_order=2))
    landing_repo1.reorder_credentials([c2.id, c1.id])

    asset = media_repo1.save(
        MediaAsset(
            id="m1",
            filename="abc.png",
            original_name="photo.png",
            mime_type="image/png",
            size_bytes=len(VALID_PNG_BYTES),
            storage_key="2026/11/abc.png",
            public_url="/media/2026/11/abc.png",
        )
    )
    assert asset.created_at.tzinfo == timezone.utc
    engine1.dispose()

    # Open a brand new engine & session factory against the same SQLite file
    engine2, sf2 = build_engine_and_session(f"sqlite:///{db_file}")
    post_repo2 = SqlAlchemyPostRepository(sf2)
    landing_repo2 = SqlAlchemyLandingRepository(sf2)
    media_repo2 = SqlAlchemyMediaRepository(sf2)

    loaded_post = post_repo2.get_by_id("post-1")
    assert loaded_post is not None
    assert loaded_post.tags == ["python", "sqlalchemy"]
    assert loaded_post.blocks[0].text == "Hello world"
    assert loaded_post.created_at.tzinfo == timezone.utc

    assert [s.id for s in landing_repo2.list_skills()] == ["s3", "s1", "s2"]
    assert [p.id for p in landing_repo2.list_projects()] == ["p2", "p1"]
    assert [e.id for e in landing_repo2.list_events()] == ["e2", "e1"]
    assert [c.id for c in landing_repo2.list_credentials()] == ["c2", "c1"]

    listed_media = media_repo2.list_all()
    assert len(listed_media) == 1
    assert listed_media[0].created_at.tzinfo == timezone.utc
    media_repo2.delete("m1")
    assert media_repo2.get_by_id("m1") is None

    post_repo2.delete("post-1")
    assert post_repo2.get_by_id("post-1") is None
    engine2.dispose()


def test_sqlalchemy_telemetry_aggregation_and_dwell_bounce_semantics(
    tmp_path: Path,
) -> None:
    (
        engine,
        _sf,
        _user_repo,
        post_repo,
        landing_repo,
        _media_repo,
        telemetry_repo,
    ) = _make_sqlite_repos(tmp_path)

    post_repo.save(
        BlogPost(
            id="bp-1",
            slug="hex-arch",
            title="Hexagonal Architecture",
            status=PostStatus.PUBLISHED,
            published_at=datetime.now(timezone.utc),
        )
    )
    landing_repo.save_project(
        ProjectItem(id="pj-1", slug="naskob", title="NasKob Platform")
    )

    now = datetime.now(timezone.utc)
    # Session 1 (visitor A): pageview (bounce=True, dwell=0) -> dwell update (bounce=False, dwell=45)
    telemetry_repo.record(
        TelemetryEvent(
            id="t1",
            page_path="/blog/hex-arch",
            content_type="blog",
            content_slug="hex-arch",
            visitor_hash="vis-a",
            session_id="sess-1",
            event_type="pageview",
            dwell_time_sec=0,
            is_bounce=True,
            created_at=now - timedelta(hours=2),
        )
    )
    telemetry_repo.record(
        TelemetryEvent(
            id="t2",
            page_path="/blog/hex-arch",
            content_type="blog",
            content_slug="hex-arch",
            visitor_hash="vis-a",
            session_id="sess-1",
            event_type="dwell",
            dwell_time_sec=45,
            is_bounce=False,
            created_at=now - timedelta(hours=2) + timedelta(seconds=45),
        )
    )
    # Session 2 (visitor B): bounced blog visit (dwell=5, is_bounce=True)
    telemetry_repo.record(
        TelemetryEvent(
            id="t3",
            page_path="/blog/hex-arch",
            content_type="blog",
            content_slug="hex-arch",
            visitor_hash="vis-b",
            session_id="sess-2",
            event_type="pageview",
            dwell_time_sec=5,
            is_bounce=True,
            created_at=now - timedelta(hours=1),
        )
    )
    # Session 3 (visitor A): project pageview 3 days ago (outside 1d, inside 7d)
    telemetry_repo.record(
        TelemetryEvent(
            id="t4",
            page_path="/projects/naskob",
            content_type="project",
            content_slug="naskob",
            visitor_hash="vis-a",
            session_id="sess-3",
            event_type="pageview",
            dwell_time_sec=30,
            is_bounce=False,
            created_at=now - timedelta(days=3),
        )
    )

    dash_1d = telemetry_repo.get_dashboard(MetricsPeriod.ONE_DAY)
    assert dash_1d.total_views == 2
    assert dash_1d.unique_visitors == 2
    assert dash_1d.avg_dwell_sec == pytest.approx(25.0)  # (45 + 5) / 2
    assert dash_1d.bounce_rate == pytest.approx(0.5)  # 1 of 2 visits bounced
    assert len(dash_1d.daily_traffic) >= 1
    assert len(dash_1d.section_breakdown) == 1
    assert dash_1d.section_breakdown[0].content_type == "blog"
    assert dash_1d.top_content[0].title == "Hexagonal Architecture"
    assert dash_1d.top_content[0].views == 2

    dash_7d = telemetry_repo.get_dashboard(MetricsPeriod.SEVEN_DAYS)
    assert dash_7d.total_views == 3
    assert dash_7d.unique_visitors == 2
    assert len(dash_7d.section_breakdown) == 2

    dash_proj = telemetry_repo.get_dashboard(MetricsPeriod.SEVEN_DAYS, scope="project")
    assert dash_proj.total_views == 1
    assert dash_proj.top_content[0].content_slug == "naskob"
    assert dash_proj.top_content[0].title == "NasKob Platform"

    csv_rows = telemetry_repo.export_csv_rows(MetricsPeriod.SEVEN_DAYS, scope="blog")
    assert len(csv_rows) == 1
    assert csv_rows[0]["content_slug"] == "hex-arch"
    assert csv_rows[0]["views"] == 2
    assert csv_rows[0]["avg_dwell_sec"] == pytest.approx(25.0)
    assert csv_rows[0]["bounce_rate"] == pytest.approx(0.5)

    engine.dispose()


def test_pbkdf2_password_hasher_and_jwt_token_service() -> None:
    hasher = Pbkdf2PasswordHasher(iterations=120_000)
    assert isinstance(hasher, PasswordHasherPort)

    hashed = hasher.hash_password("CorrectHorseBatteryStaple!")
    assert hashed.startswith("pbkdf2:sha256:120000:")
    assert hasher.verify_password("CorrectHorseBatteryStaple!", hashed) is True
    assert hasher.verify_password("wrong-password", hashed) is False
    assert hasher.verify_password("anything", "malformed-hash") is False

    token_svc = JwtTokenService(secret="test-secret-key-at-least-32-characters-long", ttl_minutes=60)
    assert isinstance(token_svc, TokenServicePort)

    token = token_svc.create_token(subject="user-42", role="admin")
    claims = token_svc.decode_token(token)
    assert claims["sub"] == "user-42"
    assert claims["role"] == "admin"

    with pytest.raises(UnauthorizedError):
        token_svc.decode_token(token + "tamper")

    expired_svc = JwtTokenService(
        secret="test-secret-key-at-least-32-characters-long", ttl_minutes=-5
    )
    expired_token = expired_svc.create_token(subject="user-42", role="admin")
    with pytest.raises(UnauthorizedError):
        token_svc.decode_token(expired_token)

    telemetry_hasher = SaltedSha256TelemetryHasher(salt="super-salt")
    assert isinstance(telemetry_hasher, TelemetryHasherPort)
    h1 = telemetry_hasher.hash_visitor("192.168.1.10|Mozilla")
    h2 = telemetry_hasher.hash_visitor("192.168.1.10|Mozilla")
    h3 = telemetry_hasher.hash_visitor("192.168.1.11|Mozilla")
    assert h1 == h2
    assert h1 != h3
    assert len(h1) == 64


def test_local_media_storage_valid_magic_bytes_and_traversal_rejection(
    tmp_path: Path,
) -> None:
    storage = LocalMediaStorageAdapter(base_dir=tmp_path / "uploads", public_prefix="/media")
    assert isinstance(storage, MediaStoragePort)

    png_res = storage.store("avatar.png", VALID_PNG_BYTES, "image/png")
    assert png_res.filename.endswith(".png")
    assert "avatar" not in png_res.filename
    stored_file = (tmp_path / "uploads" / png_res.storage_key).resolve()
    assert stored_file.is_file()
    assert stored_file.read_bytes() == VALID_PNG_BYTES
    assert png_res.public_url == f"/media/{png_res.storage_key}"

    jpg_res = storage.store("photo.jpeg", VALID_JPEG_BYTES, "image/jpeg")
    assert jpg_res.filename.endswith(".jpeg")
    assert (tmp_path / "uploads" / jpg_res.storage_key).is_file()

    gif_res = storage.store("anim.gif", VALID_GIF_BYTES, "image/gif")
    assert (tmp_path / "uploads" / gif_res.storage_key).is_file()

    webp_res = storage.store("pic.webp", VALID_WEBP_BYTES, "image/webp")
    assert (tmp_path / "uploads" / webp_res.storage_key).is_file()

    # Spoofed polyglot / HTML disguised as PNG
    with pytest.raises(MediaRejectedError):
        storage.store("evil.png", b"<script>alert(1)</script>", "image/png")

    # SVG rejected
    with pytest.raises(MediaRejectedError):
        storage.store("vector.svg", b"<svg></svg>", "image/svg+xml")

    # Path traversal protection on delete
    with pytest.raises((MediaRejectedError, ValidationDomainError)):
        storage.delete("../escape.png")
    with pytest.raises((MediaRejectedError, ValidationDomainError)):
        storage.delete("/etc/passwd")

    storage.delete(png_res.storage_key)
    assert not stored_file.exists()


def test_s3_media_storage_adapter_with_stub_client() -> None:
    class StubS3Client:
        def __init__(self) -> None:
            self.put_calls: list[dict[str, Any]] = []
            self.delete_calls: list[dict[str, Any]] = []

        def put_object(self, **kwargs: Any) -> dict[str, Any]:
            self.put_calls.append(kwargs)
            return {"ETag": '"stub"'}

        def delete_object(self, **kwargs: Any) -> dict[str, Any]:
            self.delete_calls.append(kwargs)
            return {}

    stub = StubS3Client()
    adapter = S3MediaStorageAdapter(
        bucket="my-cms-bucket",
        region="us-east-1",
        public_base_url="https://cdn.example.com/assets",
        client=stub,
    )
    assert isinstance(adapter, MediaStoragePort)

    result = adapter.store("../../weird-name.png", VALID_PNG_BYTES, "image/png")
    assert len(stub.put_calls) == 1
    call = stub.put_calls[0]
    assert call["Bucket"] == "my-cms-bucket"
    assert call["Key"] == result.storage_key
    assert call["Body"] == VALID_PNG_BYTES
    assert call["ContentType"] == "image/png"
    assert result.public_url == f"https://cdn.example.com/assets/{result.storage_key}"

    with pytest.raises(MediaRejectedError):
        adapter.store("fake.jpg", b"not-a-jpeg", "image/jpeg")

    adapter.delete(result.storage_key)
    assert len(stub.delete_calls) == 1
    assert stub.delete_calls[0] == {
        "Bucket": "my-cms-bucket",
        "Key": result.storage_key,
    }


def test_filesystem_snapshot_exporter_writes_valid_json(tmp_path: Path) -> None:
    exporter = FilesystemSnapshotExporter(data_dir=tmp_path / "data")
    assert isinstance(exporter, SnapshotExportPort)

    portfolio_payload = {
        "profile": {"hero_title": "Construyo"},
        "skills": [{"id": "skill-kotlin", "name": "Kotlin"}],
        "projects": [],
        "events": [],
        "credentials": [],
        "recent_posts": [],
    }
    posts_payload = [
        {"id": "post-1", "slug": "hello-world", "title": "Hola Mundo"},
    ]

    portfolio_path_str = exporter.export_portfolio(portfolio_payload)
    posts_path_str = exporter.export_blog_posts(posts_payload)

    portfolio_path = Path(portfolio_path_str)
    posts_path = Path(posts_path_str)
    assert portfolio_path.name == "portfolio.json"
    assert posts_path.name == "blog-posts.json"
    assert json.loads(portfolio_path.read_text(encoding="utf-8")) == portfolio_payload
    assert json.loads(posts_path.read_text(encoding="utf-8")) == posts_payload


def test_supabase_storage_adapter_and_postgres_url_normalization() -> None:
    from infrastructure.db.session import build_engine_and_session, normalize_database_url
    from infrastructure.storage.media_storage import SupabaseStorageAdapter

    assert normalize_database_url("postgres://u:p@db.supabase.co:5432/postgres").startswith(
        "postgresql+psycopg://"
    )
    assert normalize_database_url("postgresql://u:p@db.supabase.co:5432/postgres").startswith(
        "postgresql+psycopg://"
    )
    pg_engine, _ = build_engine_and_session(
        "postgresql://u:p@aws-2-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require",
        serverless=True,
    )
    assert pg_engine.dialect.name == "postgresql"
    pg_engine.dispose()

    class StubHttpResponse:
        def __init__(self, status_code: int = 200, text: str = "") -> None:
            self.status_code = status_code
            self.text = text

    class StubHttpClient:
        def __init__(self) -> None:
            self.posts: list[tuple[str, bytes, dict[str, str]]] = []
            self.deletes: list[tuple[str, dict[str, str]]] = []

        def post(self, url: str, *, content: bytes, headers: dict[str, str]) -> StubHttpResponse:
            self.posts.append((url, content, headers))
            return StubHttpResponse(200)

        def delete(self, url: str, *, headers: dict[str, str]) -> StubHttpResponse:
            self.deletes.append((url, headers))
            return StubHttpResponse(200)

    client = StubHttpClient()
    adapter = SupabaseStorageAdapter(
        supabase_url="https://xyz.supabase.co",
        service_key="service-role-secret",
        bucket="cms-media",
        client=client,
    )
    assert isinstance(adapter, MediaStoragePort)

    result = adapter.store("cover.png", VALID_PNG_BYTES, "image/png")
    assert result.public_url == f"https://xyz.supabase.co/storage/v1/object/public/cms-media/{result.storage_key}"
    assert len(client.posts) == 1
    assert client.posts[0][0].endswith(f"/storage/v1/object/cms-media/{result.storage_key}")
    assert client.posts[0][1] == VALID_PNG_BYTES

    adapter.delete(result.storage_key)
    assert len(client.deletes) == 1
    assert client.deletes[0][0].endswith(f"/storage/v1/object/cms-media/{result.storage_key}")


def test_vercel_blob_storage_adapter_with_stub_ops() -> None:
    from types import SimpleNamespace
    from infrastructure.storage.media_storage import VercelBlobStorageAdapter

    calls: list[tuple[str, object]] = []

    def stub_put(pathname: str, body: bytes, **kwargs: Any) -> SimpleNamespace:
        calls.append(("put", pathname))
        return SimpleNamespace(url=f"https://public.blob.vercel-storage.com/{pathname}")

    def stub_delete(target: str) -> None:
        calls.append(("delete", target))

    adapter = VercelBlobStorageAdapter(put_fn=stub_put, delete_fn=stub_delete)
    assert isinstance(adapter, MediaStoragePort)

    result = adapter.store("hero.png", VALID_PNG_BYTES, "image/png")
    assert result.public_url.startswith("https://public.blob.vercel-storage.com/")
    adapter.delete(result.storage_key)
    assert calls[0][0] == "put"
    assert calls[1][0] == "delete"
