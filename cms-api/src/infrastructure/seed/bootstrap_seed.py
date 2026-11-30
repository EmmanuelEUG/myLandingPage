from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any
from uuid import uuid4

from application.ports import (
    LandingRepositoryPort,
    PasswordHasherPort,
    PostRepositoryPort,
    UserRepositoryPort,
)
from domain.entities import (
    BlogPost,
    ContentBlock,
    CredentialItem,
    EventItem,
    LandingProfile,
    PostStatus,
    ProjectItem,
    SkillItem,
    User,
    UserRole,
)
from infrastructure.config import CmsSettings


def _parse_iso_datetime(raw: str | None) -> datetime | None:
    if not raw or not isinstance(raw, str):
        return None
    normalized = raw.strip()
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    parsed = datetime.fromisoformat(normalized)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _read_json_file(path: Path) -> Any:
    if not path.is_file():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def bootstrap_seed(
    settings: CmsSettings,
    user_repo: UserRepositoryPort,
    post_repo: PostRepositoryPort,
    landing_repo: LandingRepositoryPort,
    password_hasher: PasswordHasherPort,
    data_dir: Path | None = None,
) -> dict[str, int]:
    """Idempotently seed admin account, portfolio sections, and initial blog posts."""
    counts = {
        "users": 0,
        "profile": 0,
        "skills": 0,
        "projects": 0,
        "events": 0,
        "credentials": 0,
        "posts": 0,
    }

    admin_email = settings.admin_email.strip().lower()
    if user_repo.get_by_email(admin_email) is None:
        admin = User(
            id=uuid4().hex,
            email=admin_email,
            username=settings.admin_username,
            display_name=settings.admin_display_name,
            password_hash=password_hasher.hash_password(settings.admin_password),
            role=UserRole.ADMIN,
        )
        user_repo.save(admin)
        counts["users"] += 1

    resolved_dir = Path(data_dir) if data_dir is not None else settings.resolve_data_dir()

    portfolio_data = _read_json_file(resolved_dir / "portfolio.json")
    if isinstance(portfolio_data, dict):
        counts["profile"] += _seed_profile(landing_repo, portfolio_data.get("profile"))
        counts["skills"] += _seed_skills(landing_repo, portfolio_data.get("skills") or [])
        counts["projects"] += _seed_projects(landing_repo, portfolio_data.get("projects") or [])
        counts["events"] += _seed_events(landing_repo, portfolio_data.get("events") or [])
        counts["credentials"] += _seed_credentials(
            landing_repo, portfolio_data.get("credentials") or []
        )

    posts_data = _read_json_file(resolved_dir / "blog-posts.json")
    if isinstance(posts_data, list):
        counts["posts"] += _seed_posts(post_repo, posts_data)

    return counts


def _seed_profile(
    landing_repo: LandingRepositoryPort, raw_profile: Any
) -> int:
    if not isinstance(raw_profile, dict) or landing_repo.get_profile() is not None:
        return 0
    profile = LandingProfile(
        eyebrow=str(raw_profile.get("eyebrow", "")),
        hero_title=str(raw_profile.get("hero_title", "")),
        hero_accent=str(raw_profile.get("hero_accent", "")),
        hero_lede=str(raw_profile.get("hero_lede", "")),
        manifesto_kicker=str(raw_profile.get("manifesto_kicker", "")),
        manifesto_title=str(raw_profile.get("manifesto_title", "")),
        manifesto_accent=str(raw_profile.get("manifesto_accent", "")),
        manifesto_body=str(raw_profile.get("manifesto_body", "")),
        certificates_folder_url=str(raw_profile.get("certificates_folder_url", "")),
        github_url=str(raw_profile.get("github_url", "")),
        email=str(raw_profile.get("email", "")),
    )
    landing_repo.save_profile(profile)
    return 1


def _seed_skills(landing_repo: LandingRepositoryPort, raw_skills: list[Any]) -> int:
    existing_ids = {item.id for item in landing_repo.list_skills()}
    inserted = 0
    for idx, raw in enumerate(raw_skills, start=1):
        if not isinstance(raw, dict):
            continue
        item_id = str(raw.get("id") or f"skill-{idx}")
        if item_id in existing_ids:
            continue
        landing_repo.save_skill(
            SkillItem(
                id=item_id,
                name=str(raw.get("name", "")),
                category_label=str(raw.get("category_label", "")),
                icon_url=str(raw.get("icon_url", "")),
                sort_order=int(raw.get("sort_order", idx)),
                visible=bool(raw.get("visible", True)),
            )
        )
        existing_ids.add(item_id)
        inserted += 1
    return inserted


def _seed_projects(landing_repo: LandingRepositoryPort, raw_projects: list[Any]) -> int:
    existing = landing_repo.list_projects()
    existing_ids = {item.id for item in existing}
    existing_slugs = {item.slug for item in existing}
    inserted = 0
    for idx, raw in enumerate(raw_projects, start=1):
        if not isinstance(raw, dict):
            continue
        item_id = str(raw.get("id") or f"proj-{idx}")
        slug = str(raw.get("slug", ""))
        if item_id in existing_ids or slug in existing_slugs:
            continue
        repo_links = [
            {str(k): str(v) for k, v in link.items()}
            for link in (raw.get("repo_links") or [])
            if isinstance(link, dict)
        ]
        landing_repo.save_project(
            ProjectItem(
                id=item_id,
                slug=slug,
                title=str(raw.get("title", "")),
                subtitle=str(raw.get("subtitle", "")),
                summary=str(raw.get("summary", "")),
                category_tag=str(raw.get("category_tag", "")),
                stack_tags=[str(tag) for tag in (raw.get("stack_tags") or [])],
                art_theme=str(raw.get("art_theme", "")),
                cover_image=str(raw.get("cover_image", "")),
                repo_links=repo_links,
                demo_url=str(raw.get("demo_url", "")),
                detail_url=str(raw.get("detail_url", "")),
                featured=bool(raw.get("featured", False)),
                sort_order=int(raw.get("sort_order", idx)),
                visible=bool(raw.get("visible", True)),
            )
        )
        existing_ids.add(item_id)
        existing_slugs.add(slug)
        inserted += 1
    return inserted


def _seed_events(landing_repo: LandingRepositoryPort, raw_events: list[Any]) -> int:
    existing = landing_repo.list_events()
    existing_ids = {item.id for item in existing}
    existing_slugs = {item.slug for item in existing}
    inserted = 0
    for idx, raw in enumerate(raw_events, start=1):
        if not isinstance(raw, dict):
            continue
        item_id = str(raw.get("id") or f"evt-{idx}")
        slug = str(raw.get("slug", ""))
        if item_id in existing_ids or slug in existing_slugs:
            continue
        landing_repo.save_event(
            EventItem(
                id=item_id,
                slug=slug,
                title=str(raw.get("title", "")),
                location_year=str(raw.get("location_year", "")),
                badge=str(raw.get("badge", "")),
                summary=str(raw.get("summary", "")),
                image_url=str(raw.get("image_url", "")),
                detail_url=str(raw.get("detail_url", "")),
                sort_order=int(raw.get("sort_order", idx)),
                visible=bool(raw.get("visible", True)),
            )
        )
        existing_ids.add(item_id)
        existing_slugs.add(slug)
        inserted += 1
    return inserted


def _seed_credentials(
    landing_repo: LandingRepositoryPort, raw_credentials: list[Any]
) -> int:
    existing_ids = {item.id for item in landing_repo.list_credentials()}
    inserted = 0
    for idx, raw in enumerate(raw_credentials, start=1):
        if not isinstance(raw, dict):
            continue
        item_id = str(raw.get("id") or f"cred-{idx}")
        if item_id in existing_ids:
            continue
        landing_repo.save_credential(
            CredentialItem(
                id=item_id,
                year=str(raw.get("year", "")),
                title=str(raw.get("title", "")),
                issuer=str(raw.get("issuer", "")),
                url=str(raw.get("url", "")),
                sort_order=int(raw.get("sort_order", idx)),
                visible=bool(raw.get("visible", True)),
            )
        )
        existing_ids.add(item_id)
        inserted += 1
    return inserted


def _seed_posts(post_repo: PostRepositoryPort, raw_posts: list[Any]) -> int:
    inserted = 0
    now = datetime.now(timezone.utc)
    for raw in raw_posts:
        if not isinstance(raw, dict):
            continue
        slug = str(raw.get("slug", ""))
        post_id = str(raw.get("id") or uuid4().hex)
        if not slug or post_repo.get_by_slug(slug) is not None or post_repo.get_by_id(post_id) is not None:
            continue

        blocks = [
            ContentBlock.from_dict(block)
            for block in (raw.get("blocks") or [])
            if isinstance(block, dict)
        ]
        published_at = _parse_iso_datetime(raw.get("published_at"))
        created_at = _parse_iso_datetime(raw.get("created_at")) or published_at or now
        updated_at = _parse_iso_datetime(raw.get("updated_at")) or published_at or now
        status = PostStatus(str(raw.get("status", PostStatus.PUBLISHED.value)))

        post = BlogPost(
            id=post_id,
            tenant_id=str(raw.get("tenant_id", "default")),
            slug=slug,
            title=str(raw.get("title", "")),
            excerpt=str(raw.get("excerpt", "")),
            content_markdown=str(raw.get("content_markdown", "")),
            blocks=blocks,
            category=str(raw.get("category", "")),
            tags=[str(tag) for tag in (raw.get("tags") or [])],
            status=status,
            cover_image=str(raw.get("cover_image", "")),
            author=str(raw.get("author", "")),
            reading_time_min=int(raw.get("reading_time_min", 0)),
            show_toc=bool(raw.get("show_toc", True)),
            seo_title=str(raw.get("seo_title", "")),
            seo_description=str(raw.get("seo_description", "")),
            published_at=published_at,
            created_at=created_at,
            updated_at=updated_at,
        )
        post_repo.save(post)
        inserted += 1
    return inserted
