from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any
from uuid import uuid4

from application.ports import (
    LandingRepositoryPort,
    PostRepositoryPort,
    SnapshotExportPort,
)
from domain.entities import (
    CredentialItem,
    EventItem,
    LandingProfile,
    ProjectItem,
    SkillItem,
)
from domain.errors import ConflictError, NotFoundError, ValidationDomainError
from domain.value_objects import Slug

from ._payload import pick_bool, pick_str, pick_str_list
from .posts import serialize_post_detail, serialize_post_summary

VALID_SECTIONS = ("skills", "projects", "events", "credentials")


def _validate_section(section: str) -> str:
    if section not in VALID_SECTIONS:
        raise ValidationDomainError(
            f"Invalid landing section '{section}'. Expected one of {VALID_SECTIONS}."
        )
    return section


def _resolve_item_slug(
    payload: dict[str, Any], title: str, existing_slug: str | None
) -> str:
    raw_slug = payload.get("slug")
    if raw_slug is not None and str(raw_slug).strip():
        return Slug(str(raw_slug).strip()).value
    if existing_slug:
        return existing_slug
    return Slug.from_text(title).value


def _resolve_sort_order(
    payload: dict[str, Any], existing_order: int | None, current_items: list[Any]
) -> int:
    raw = payload.get("sort_order")
    if raw is not None:
        if isinstance(raw, bool):
            raise ValidationDomainError(
                "sort_order must be an integer, not a boolean."
            )
        if isinstance(raw, int):
            return raw
        if isinstance(raw, str):
            try:
                return int(raw.strip())
            except ValueError as exc:
                raise ValidationDomainError(f"Invalid sort_order '{raw}'.") from exc
        raise ValidationDomainError(f"Invalid sort_order '{raw}'.")
    if existing_order is not None:
        return existing_order
    return max((item.sort_order for item in current_items), default=0) + 1


@dataclass(slots=True)
class GetPublicPortfolio:
    """Assemble the canonical public portfolio payload with optional hidden items."""

    landing_repo: LandingRepositoryPort
    post_repo: PostRepositoryPort

    def execute(self, include_hidden: bool = False) -> dict[str, Any]:
        profile = self.landing_repo.get_profile() or LandingProfile()
        skills = sorted(self.landing_repo.list_skills(), key=lambda item: item.sort_order)
        projects = sorted(
            self.landing_repo.list_projects(), key=lambda item: item.sort_order
        )
        events = sorted(self.landing_repo.list_events(), key=lambda item: item.sort_order)
        credentials = sorted(
            self.landing_repo.list_credentials(), key=lambda item: item.sort_order
        )

        if not include_hidden:
            skills = [item for item in skills if item.visible]
            projects = [item for item in projects if item.visible]
            events = [item for item in events if item.visible]
            credentials = [item for item in credentials if item.visible]

        recent_posts = self.post_repo.list_published(limit=3, offset=0)[:3]

        return {
            "profile": asdict(profile),
            "skills": [asdict(item) for item in skills],
            "projects": [asdict(item) for item in projects],
            "events": [asdict(item) for item in events],
            "credentials": [asdict(item) for item in credentials],
            "recent_posts": [serialize_post_summary(post) for post in recent_posts],
        }


@dataclass(slots=True)
class GetProjectBySlug:
    """Fetch a single visible portfolio project by slug."""

    landing_repo: LandingRepositoryPort

    def execute(self, slug: str) -> ProjectItem:
        project = self.landing_repo.get_project_by_slug(slug)
        if project is None or not project.visible:
            raise NotFoundError(f"Project '{slug}' not found.")
        return project


@dataclass(slots=True)
class GetEventBySlug:
    """Fetch a single visible portfolio event by slug."""

    landing_repo: LandingRepositoryPort

    def execute(self, slug: str) -> EventItem:
        event = self.landing_repo.get_event_by_slug(slug)
        if event is None or not event.visible:
            raise NotFoundError(f"Event '{slug}' not found.")
        return event


@dataclass(slots=True)
class UpdateProfile:
    """Update the landing page profile metadata."""

    landing_repo: LandingRepositoryPort

    def execute(self, payload: dict[str, Any]) -> LandingProfile:
        existing = self.landing_repo.get_profile() or LandingProfile()
        updated = LandingProfile(
            eyebrow=pick_str(payload, "eyebrow", existing.eyebrow),
            hero_title=pick_str(payload, "hero_title", existing.hero_title),
            hero_accent=pick_str(payload, "hero_accent", existing.hero_accent),
            hero_lede=pick_str(payload, "hero_lede", existing.hero_lede),
            manifesto_kicker=pick_str(
                payload, "manifesto_kicker", existing.manifesto_kicker
            ),
            manifesto_title=pick_str(
                payload, "manifesto_title", existing.manifesto_title
            ),
            manifesto_accent=pick_str(
                payload, "manifesto_accent", existing.manifesto_accent
            ),
            manifesto_body=pick_str(
                payload, "manifesto_body", existing.manifesto_body
            ),
            certificates_folder_url=pick_str(
                payload,
                "certificates_folder_url",
                existing.certificates_folder_url,
            ),
            github_url=pick_str(payload, "github_url", existing.github_url),
            email=pick_str(payload, "email", existing.email),
        )
        return self.landing_repo.save_profile(updated)


@dataclass(slots=True)
class UpsertSectionItem:
    """Create or update an item within a landing portfolio section."""

    landing_repo: LandingRepositoryPort

    def execute(
        self,
        section: str,
        payload: dict[str, Any],
        item_id: str | None = None,
    ) -> SkillItem | ProjectItem | EventItem | CredentialItem:
        validated = _validate_section(section)
        resolved_id = item_id or (
            str(payload["id"]) if payload.get("id") else uuid4().hex
        )

        if validated == "skills":
            return self._upsert_skill(resolved_id, payload)
        if validated == "projects":
            return self._upsert_project(resolved_id, payload)
        if validated == "events":
            return self._upsert_event(resolved_id, payload)
        return self._upsert_credential(resolved_id, payload)

    def _upsert_skill(self, resolved_id: str, payload: dict[str, Any]) -> SkillItem:
        items = self.landing_repo.list_skills()
        existing = next((i for i in items if i.id == resolved_id), None)
        item = SkillItem(
            id=resolved_id,
            name=pick_str(payload, "name", existing.name if existing else ""),
            category_label=pick_str(
                payload, "category_label", existing.category_label if existing else ""
            ),
            icon_url=pick_str(
                payload, "icon_url", existing.icon_url if existing else ""
            ),
            sort_order=_resolve_sort_order(
                payload, existing.sort_order if existing else None, items
            ),
            visible=pick_bool(
                payload, "visible", existing.visible if existing else True
            ),
        )
        return self.landing_repo.save_skill(item)

    def _upsert_project(
        self, resolved_id: str, payload: dict[str, Any]
    ) -> ProjectItem:
        items = self.landing_repo.list_projects()
        existing = next((i for i in items if i.id == resolved_id), None)
        title = pick_str(payload, "title", existing.title if existing else "")
        slug = _resolve_item_slug(
            payload, title, existing.slug if existing else None
        )
        other = self.landing_repo.get_project_by_slug(slug)
        if other is not None and other.id != resolved_id:
            raise ConflictError(f"A project with slug '{slug}' already exists.")

        stack_tags = pick_str_list(
            payload, "stack_tags", existing.stack_tags if existing else []
        )
        raw_links = payload.get("repo_links")
        if raw_links is None:
            raw_links = existing.repo_links if existing else []
        repo_links = [
            {str(k): str(v) for k, v in link.items()}
            for link in raw_links
            if isinstance(link, dict)
        ]

        item = ProjectItem(
            id=resolved_id,
            slug=slug,
            title=title,
            subtitle=pick_str(
                payload, "subtitle", existing.subtitle if existing else ""
            ),
            summary=pick_str(payload, "summary", existing.summary if existing else ""),
            category_tag=pick_str(
                payload, "category_tag", existing.category_tag if existing else ""
            ),
            stack_tags=stack_tags,
            art_theme=pick_str(
                payload, "art_theme", existing.art_theme if existing else ""
            ),
            cover_image=pick_str(
                payload, "cover_image", existing.cover_image if existing else ""
            ),
            repo_links=repo_links,
            demo_url=pick_str(
                payload, "demo_url", existing.demo_url if existing else ""
            ),
            detail_url=pick_str(
                payload, "detail_url", existing.detail_url if existing else ""
            ),
            featured=pick_bool(
                payload, "featured", existing.featured if existing else False
            ),
            sort_order=_resolve_sort_order(
                payload, existing.sort_order if existing else None, items
            ),
            visible=pick_bool(
                payload, "visible", existing.visible if existing else True
            ),
        )
        return self.landing_repo.save_project(item)

    def _upsert_event(self, resolved_id: str, payload: dict[str, Any]) -> EventItem:
        items = self.landing_repo.list_events()
        existing = next((i for i in items if i.id == resolved_id), None)
        title = pick_str(payload, "title", existing.title if existing else "")
        slug = _resolve_item_slug(
            payload, title, existing.slug if existing else None
        )
        other = self.landing_repo.get_event_by_slug(slug)
        if other is not None and other.id != resolved_id:
            raise ConflictError(f"An event with slug '{slug}' already exists.")

        item = EventItem(
            id=resolved_id,
            slug=slug,
            title=title,
            location_year=pick_str(
                payload, "location_year", existing.location_year if existing else ""
            ),
            badge=pick_str(payload, "badge", existing.badge if existing else ""),
            summary=pick_str(payload, "summary", existing.summary if existing else ""),
            image_url=pick_str(
                payload, "image_url", existing.image_url if existing else ""
            ),
            detail_url=pick_str(
                payload, "detail_url", existing.detail_url if existing else ""
            ),
            sort_order=_resolve_sort_order(
                payload, existing.sort_order if existing else None, items
            ),
            visible=pick_bool(
                payload, "visible", existing.visible if existing else True
            ),
        )
        return self.landing_repo.save_event(item)

    def _upsert_credential(
        self, resolved_id: str, payload: dict[str, Any]
    ) -> CredentialItem:
        items = self.landing_repo.list_credentials()
        existing = next((i for i in items if i.id == resolved_id), None)
        item = CredentialItem(
            id=resolved_id,
            year=pick_str(payload, "year", existing.year if existing else ""),
            title=pick_str(payload, "title", existing.title if existing else ""),
            issuer=pick_str(payload, "issuer", existing.issuer if existing else ""),
            url=pick_str(payload, "url", existing.url if existing else ""),
            sort_order=_resolve_sort_order(
                payload, existing.sort_order if existing else None, items
            ),
            visible=pick_bool(
                payload, "visible", existing.visible if existing else True
            ),
        )
        return self.landing_repo.save_credential(item)


@dataclass(slots=True)
class DeleteSectionItem:
    """Delete an item from a landing portfolio section."""

    landing_repo: LandingRepositoryPort

    def execute(self, section: str, item_id: str) -> None:
        validated = _validate_section(section)
        deleters = {
            "skills": self.landing_repo.delete_skill,
            "projects": self.landing_repo.delete_project,
            "events": self.landing_repo.delete_event,
            "credentials": self.landing_repo.delete_credential,
        }
        deleters[validated](item_id)


@dataclass(slots=True)
class ReorderSectionItems:
    """Persist display ordering for items within a landing portfolio section."""

    landing_repo: LandingRepositoryPort

    def execute(self, section: str, ordered_ids: list[str]) -> None:
        validated = _validate_section(section)
        reorderers = {
            "skills": self.landing_repo.reorder_skills,
            "projects": self.landing_repo.reorder_projects,
            "events": self.landing_repo.reorder_events,
            "credentials": self.landing_repo.reorder_credentials,
        }
        reorderers[validated](ordered_ids)


@dataclass(slots=True)
class SyncStaticSnapshots:
    """Export current public portfolio and published blog posts as static JSON snapshots."""

    landing_repo: LandingRepositoryPort
    post_repo: PostRepositoryPort
    snapshot_exporter: SnapshotExportPort

    def execute(self) -> dict[str, str]:
        portfolio_payload = GetPublicPortfolio(
            self.landing_repo, self.post_repo
        ).execute(include_hidden=False)
        portfolio_snapshot = self.snapshot_exporter.export_portfolio(portfolio_payload)

        published_posts = self.post_repo.list_published(limit=100, offset=0)
        serialized_posts = [serialize_post_detail(post) for post in published_posts]
        blog_posts_snapshot = self.snapshot_exporter.export_blog_posts(serialized_posts)

        return {
            "portfolio_snapshot": portfolio_snapshot,
            "blog_posts_snapshot": blog_posts_snapshot,
        }
