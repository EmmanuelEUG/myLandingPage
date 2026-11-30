from __future__ import annotations

from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, TypeVar

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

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
)
from domain.errors import ConflictError
from domain.value_objects import MetricsPeriod
from infrastructure.db.models import (
    BlogPostModel,
    CredentialModel,
    EventModel,
    LandingProfileModel,
    MediaAssetModel,
    ProjectModel,
    SkillModel,
    TelemetryEventModel,
    UserModel,
)

_ModelT = TypeVar("_ModelT")


def _ensure_utc(dt: datetime | None) -> datetime | None:
    """Normalize naive SQLite datetimes or non-UTC timestamps to timezone.utc."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _require_utc(dt: datetime) -> datetime:
    normalized = _ensure_utc(dt)
    assert normalized is not None
    return normalized


def _commit_or_conflict(session: Session, conflict_message: str) -> None:
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ConflictError(conflict_message) from exc


def _upsert_model(
    session: Session,
    model_cls: type[_ModelT],
    entity_id: str,
    assign_fields: Callable[[_ModelT], None],
    conflict_message: str,
) -> _ModelT:
    model = session.get(model_cls, entity_id)
    if model is None:
        model = model_cls(id=entity_id)  # type: ignore[call-arg]
        session.add(model)
    assign_fields(model)
    _commit_or_conflict(session, conflict_message)
    session.refresh(model)
    return model


def _delete_by_id(session_factory: sessionmaker[Session], model_cls: type[Any], entity_id: str) -> None:
    with session_factory() as session:
        row = session.get(model_cls, entity_id)
        if row is not None:
            session.delete(row)
            session.commit()


def _reorder_items(
    session_factory: sessionmaker[Session], model_cls: type[Any], ordered_ids: list[str]
) -> None:
    with session_factory() as session:
        rows = list(
            session.scalars(
                select(model_cls).order_by(model_cls.sort_order.asc(), model_cls.id.asc())
            )
        )
        by_id = {row.id: row for row in rows}
        seen: set[str] = set()
        next_order = 1
        for item_id in ordered_ids:
            row = by_id.get(item_id)
            if row is not None and item_id not in seen:
                row.sort_order = next_order
                next_order += 1
                seen.add(item_id)
        for row in rows:
            if row.id not in seen:
                row.sort_order = next_order
                next_order += 1
        session.commit()


def _to_user(row: UserModel) -> User:
    return User(
        id=row.id,
        email=row.email,
        username=row.username,
        display_name=row.display_name,
        password_hash=row.password_hash,
        role=UserRole(row.role),
        tenant_id=row.tenant_id,
        is_active=row.is_active,
        created_at=_require_utc(row.created_at),
    )


def _to_post(row: BlogPostModel) -> BlogPost:
    blocks = [ContentBlock.from_dict(raw) for raw in (row.blocks_json or []) if isinstance(raw, dict)]
    return BlogPost(
        id=row.id,
        tenant_id=row.tenant_id,
        slug=row.slug,
        title=row.title,
        excerpt=row.excerpt,
        content_markdown=row.content_markdown,
        blocks=blocks,
        category=row.category,
        tags=list(row.tags_json or []),
        status=PostStatus(row.status),
        cover_image=row.cover_image,
        author=row.author,
        reading_time_min=row.reading_time_min,
        show_toc=row.show_toc,
        seo_title=row.seo_title,
        seo_description=row.seo_description,
        published_at=_ensure_utc(row.published_at),
        created_at=_require_utc(row.created_at),
        updated_at=_require_utc(row.updated_at),
    )


def _to_profile(row: LandingProfileModel) -> LandingProfile:
    return LandingProfile(
        eyebrow=row.eyebrow,
        hero_title=row.hero_title,
        hero_accent=row.hero_accent,
        hero_lede=row.hero_lede,
        manifesto_kicker=row.manifesto_kicker,
        manifesto_title=row.manifesto_title,
        manifesto_accent=row.manifesto_accent,
        manifesto_body=row.manifesto_body,
        certificates_folder_url=row.certificates_folder_url,
        github_url=row.github_url,
        email=row.email,
    )


def _to_skill(row: SkillModel) -> SkillItem:
    return SkillItem(
        id=row.id,
        name=row.name,
        category_label=row.category_label,
        icon_url=row.icon_url,
        sort_order=row.sort_order,
        visible=row.visible,
    )


def _to_project(row: ProjectModel) -> ProjectItem:
    return ProjectItem(
        id=row.id,
        slug=row.slug,
        title=row.title,
        subtitle=row.subtitle,
        summary=row.summary,
        category_tag=row.category_tag,
        stack_tags=list(row.stack_tags_json or []),
        art_theme=row.art_theme,
        cover_image=row.cover_image,
        repo_links=[dict(link) for link in (row.repo_links_json or []) if isinstance(link, dict)],
        demo_url=row.demo_url,
        detail_url=row.detail_url,
        featured=row.featured,
        sort_order=row.sort_order,
        visible=row.visible,
    )


def _to_event(row: EventModel) -> EventItem:
    return EventItem(
        id=row.id,
        slug=row.slug,
        title=row.title,
        location_year=row.location_year,
        badge=row.badge,
        summary=row.summary,
        image_url=row.image_url,
        detail_url=row.detail_url,
        sort_order=row.sort_order,
        visible=row.visible,
    )


def _to_credential(row: CredentialModel) -> CredentialItem:
    return CredentialItem(
        id=row.id,
        year=row.year,
        title=row.title,
        issuer=row.issuer,
        url=row.url,
        sort_order=row.sort_order,
        visible=row.visible,
    )


def _to_media(row: MediaAssetModel) -> MediaAsset:
    return MediaAsset(
        id=row.id,
        filename=row.filename,
        original_name=row.original_name,
        mime_type=row.mime_type,
        size_bytes=row.size_bytes,
        storage_key=row.storage_key,
        public_url=row.public_url,
        created_at=_require_utc(row.created_at),
    )


class SqlAlchemyUserRepository:
    """SQLAlchemy persistence adapter for UserRepositoryPort."""

    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def get_by_email(self, email: str) -> User | None:
        normalized = email.strip().lower()
        with self._session_factory() as session:
            row = session.scalar(select(UserModel).where(UserModel.email == normalized))
            return _to_user(row) if row is not None else None

    def get_by_id(self, user_id: str) -> User | None:
        with self._session_factory() as session:
            row = session.get(UserModel, user_id)
            return _to_user(row) if row is not None else None

    def save(self, user: User) -> User:
        normalized_email = user.email.strip().lower()

        def assign(model: UserModel) -> None:
            model.email = normalized_email
            model.username = user.username
            model.display_name = user.display_name
            model.password_hash = user.password_hash
            model.role = user.role.value
            model.tenant_id = user.tenant_id
            model.is_active = user.is_active
            model.created_at = _require_utc(user.created_at)

        with self._session_factory() as session:
            saved = _upsert_model(
                session,
                UserModel,
                user.id,
                assign,
                f"User with email '{normalized_email}' already exists.",
            )
            return _to_user(saved)


class SqlAlchemyPostRepository:
    """SQLAlchemy persistence adapter for PostRepositoryPort."""

    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def list_published(self, limit: int = 20, offset: int = 0) -> list[BlogPost]:
        with self._session_factory() as session:
            stmt = (
                select(BlogPostModel)
                .where(BlogPostModel.status == PostStatus.PUBLISHED.value)
                .order_by(BlogPostModel.published_at.desc(), BlogPostModel.created_at.desc())
                .offset(offset)
                .limit(limit)
            )
            return [_to_post(row) for row in session.scalars(stmt)]

    def list_all(
        self, limit: int = 50, offset: int = 0, status: str | None = None
    ) -> list[BlogPost]:
        with self._session_factory() as session:
            stmt = select(BlogPostModel)
            if status:
                stmt = stmt.where(BlogPostModel.status == status)
            stmt = (
                stmt.order_by(BlogPostModel.created_at.desc(), BlogPostModel.id.asc())
                .offset(offset)
                .limit(limit)
            )
            return [_to_post(row) for row in session.scalars(stmt)]

    def get_by_slug(self, slug: str) -> BlogPost | None:
        with self._session_factory() as session:
            row = session.scalar(select(BlogPostModel).where(BlogPostModel.slug == slug))
            return _to_post(row) if row is not None else None

    def get_by_id(self, post_id: str) -> BlogPost | None:
        with self._session_factory() as session:
            row = session.get(BlogPostModel, post_id)
            return _to_post(row) if row is not None else None

    def save(self, post: BlogPost) -> BlogPost:
        def assign(model: BlogPostModel) -> None:
            model.tenant_id = post.tenant_id
            model.slug = post.slug
            model.title = post.title
            model.excerpt = post.excerpt
            model.content_markdown = post.content_markdown
            model.blocks_json = [asdict(block) for block in post.blocks]
            model.category = post.category
            model.tags_json = list(post.tags)
            model.status = post.status.value
            model.cover_image = post.cover_image
            model.author = post.author
            model.reading_time_min = post.reading_time_min
            model.show_toc = post.show_toc
            model.seo_title = post.seo_title
            model.seo_description = post.seo_description
            model.published_at = _ensure_utc(post.published_at)
            model.created_at = _require_utc(post.created_at)
            model.updated_at = _require_utc(post.updated_at)

        with self._session_factory() as session:
            saved = _upsert_model(
                session,
                BlogPostModel,
                post.id,
                assign,
                f"A post with slug '{post.slug}' already exists.",
            )
            return _to_post(saved)

    def delete(self, post_id: str) -> None:
        _delete_by_id(self._session_factory, BlogPostModel, post_id)

    def count_published(self) -> int:
        with self._session_factory() as session:
            stmt = (
                select(func.count())
                .select_from(BlogPostModel)
                .where(BlogPostModel.status == PostStatus.PUBLISHED.value)
            )
            return int(session.scalar(stmt) or 0)


class SqlAlchemyLandingRepository:
    """SQLAlchemy persistence adapter for LandingRepositoryPort."""

    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def get_profile(self) -> LandingProfile | None:
        with self._session_factory() as session:
            row = session.get(LandingProfileModel, "default")
            return _to_profile(row) if row is not None else None

    def save_profile(self, profile: LandingProfile) -> LandingProfile:
        def assign(model: LandingProfileModel) -> None:
            model.eyebrow = profile.eyebrow
            model.hero_title = profile.hero_title
            model.hero_accent = profile.hero_accent
            model.hero_lede = profile.hero_lede
            model.manifesto_kicker = profile.manifesto_kicker
            model.manifesto_title = profile.manifesto_title
            model.manifesto_accent = profile.manifesto_accent
            model.manifesto_body = profile.manifesto_body
            model.certificates_folder_url = profile.certificates_folder_url
            model.github_url = profile.github_url
            model.email = profile.email

        with self._session_factory() as session:
            saved = _upsert_model(
                session,
                LandingProfileModel,
                "default",
                assign,
                "Landing profile conflict.",
            )
            return _to_profile(saved)

    def list_skills(self) -> list[SkillItem]:
        with self._session_factory() as session:
            rows = session.scalars(
                select(SkillModel).order_by(SkillModel.sort_order.asc(), SkillModel.id.asc())
            )
            return [_to_skill(row) for row in rows]

    def save_skill(self, item: SkillItem) -> SkillItem:
        def assign(model: SkillModel) -> None:
            model.name = item.name
            model.category_label = item.category_label
            model.icon_url = item.icon_url
            model.sort_order = item.sort_order
            model.visible = item.visible

        with self._session_factory() as session:
            saved = _upsert_model(
                session,
                SkillModel,
                item.id,
                assign,
                f"Skill '{item.id}' conflicts with an existing record.",
            )
            return _to_skill(saved)

    def delete_skill(self, item_id: str) -> None:
        _delete_by_id(self._session_factory, SkillModel, item_id)

    def reorder_skills(self, ordered_ids: list[str]) -> None:
        _reorder_items(self._session_factory, SkillModel, ordered_ids)

    def list_projects(self) -> list[ProjectItem]:
        with self._session_factory() as session:
            rows = session.scalars(
                select(ProjectModel).order_by(ProjectModel.sort_order.asc(), ProjectModel.id.asc())
            )
            return [_to_project(row) for row in rows]

    def get_project_by_slug(self, slug: str) -> ProjectItem | None:
        with self._session_factory() as session:
            row = session.scalar(select(ProjectModel).where(ProjectModel.slug == slug))
            return _to_project(row) if row is not None else None

    def save_project(self, item: ProjectItem) -> ProjectItem:
        def assign(model: ProjectModel) -> None:
            model.slug = item.slug
            model.title = item.title
            model.subtitle = item.subtitle
            model.summary = item.summary
            model.category_tag = item.category_tag
            model.stack_tags_json = list(item.stack_tags)
            model.art_theme = item.art_theme
            model.cover_image = item.cover_image
            model.repo_links_json = [dict(link) for link in item.repo_links]
            model.demo_url = item.demo_url
            model.detail_url = item.detail_url
            model.featured = item.featured
            model.sort_order = item.sort_order
            model.visible = item.visible

        with self._session_factory() as session:
            saved = _upsert_model(
                session,
                ProjectModel,
                item.id,
                assign,
                f"A project with slug '{item.slug}' already exists.",
            )
            return _to_project(saved)

    def delete_project(self, item_id: str) -> None:
        _delete_by_id(self._session_factory, ProjectModel, item_id)

    def reorder_projects(self, ordered_ids: list[str]) -> None:
        _reorder_items(self._session_factory, ProjectModel, ordered_ids)

    def list_events(self) -> list[EventItem]:
        with self._session_factory() as session:
            rows = session.scalars(
                select(EventModel).order_by(EventModel.sort_order.asc(), EventModel.id.asc())
            )
            return [_to_event(row) for row in rows]

    def get_event_by_slug(self, slug: str) -> EventItem | None:
        with self._session_factory() as session:
            row = session.scalar(select(EventModel).where(EventModel.slug == slug))
            return _to_event(row) if row is not None else None

    def save_event(self, item: EventItem) -> EventItem:
        def assign(model: EventModel) -> None:
            model.slug = item.slug
            model.title = item.title
            model.location_year = item.location_year
            model.badge = item.badge
            model.summary = item.summary
            model.image_url = item.image_url
            model.detail_url = item.detail_url
            model.sort_order = item.sort_order
            model.visible = item.visible

        with self._session_factory() as session:
            saved = _upsert_model(
                session,
                EventModel,
                item.id,
                assign,
                f"An event with slug '{item.slug}' already exists.",
            )
            return _to_event(saved)

    def delete_event(self, item_id: str) -> None:
        _delete_by_id(self._session_factory, EventModel, item_id)

    def reorder_events(self, ordered_ids: list[str]) -> None:
        _reorder_items(self._session_factory, EventModel, ordered_ids)

    def list_credentials(self) -> list[CredentialItem]:
        with self._session_factory() as session:
            rows = session.scalars(
                select(CredentialModel).order_by(
                    CredentialModel.sort_order.asc(), CredentialModel.id.asc()
                )
            )
            return [_to_credential(row) for row in rows]

    def save_credential(self, item: CredentialItem) -> CredentialItem:
        def assign(model: CredentialModel) -> None:
            model.year = item.year
            model.title = item.title
            model.issuer = item.issuer
            model.url = item.url
            model.sort_order = item.sort_order
            model.visible = item.visible

        with self._session_factory() as session:
            saved = _upsert_model(
                session,
                CredentialModel,
                item.id,
                assign,
                f"Credential '{item.id}' conflicts with an existing record.",
            )
            return _to_credential(saved)

    def delete_credential(self, item_id: str) -> None:
        _delete_by_id(self._session_factory, CredentialModel, item_id)

    def reorder_credentials(self, ordered_ids: list[str]) -> None:
        _reorder_items(self._session_factory, CredentialModel, ordered_ids)


class SqlAlchemyMediaRepository:
    """SQLAlchemy persistence adapter for MediaRepositoryPort."""

    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def save(self, asset: MediaAsset) -> MediaAsset:
        def assign(model: MediaAssetModel) -> None:
            model.filename = asset.filename
            model.original_name = asset.original_name
            model.mime_type = asset.mime_type
            model.size_bytes = asset.size_bytes
            model.storage_key = asset.storage_key
            model.public_url = asset.public_url
            model.created_at = _require_utc(asset.created_at)

        with self._session_factory() as session:
            saved = _upsert_model(
                session,
                MediaAssetModel,
                asset.id,
                assign,
                f"Media asset with storage_key '{asset.storage_key}' already exists.",
            )
            return _to_media(saved)

    def list_all(self, limit: int = 50, offset: int = 0) -> list[MediaAsset]:
        with self._session_factory() as session:
            stmt = (
                select(MediaAssetModel)
                .order_by(MediaAssetModel.created_at.desc(), MediaAssetModel.id.asc())
                .offset(offset)
                .limit(limit)
            )
            return [_to_media(row) for row in session.scalars(stmt)]

    def get_by_id(self, asset_id: str) -> MediaAsset | None:
        with self._session_factory() as session:
            row = session.get(MediaAssetModel, asset_id)
            return _to_media(row) if row is not None else None

    def delete(self, asset_id: str) -> None:
        _delete_by_id(self._session_factory, MediaAssetModel, asset_id)


@dataclass(frozen=True, slots=True)
class _VisitAggregate:
    session_id: str
    content_type: str
    content_slug: str
    visitor_hash: str
    views: int
    dwell_sec: int
    is_bounce: bool
    date_str: str


class SqlAlchemyTelemetryRepository:
    """SQLAlchemy persistence and analytics adapter for TelemetryRepositoryPort."""

    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def record(self, event: TelemetryEvent) -> None:
        with self._session_factory() as session:
            row = TelemetryEventModel(
                id=event.id,
                page_path=event.page_path,
                content_type=event.content_type,
                content_slug=event.content_slug,
                visitor_hash=event.visitor_hash,
                session_id=event.session_id,
                event_type=event.event_type,
                dwell_time_sec=event.dwell_time_sec,
                is_bounce=event.is_bounce,
                referrer=event.referrer,
                created_at=_require_utc(event.created_at),
            )
            session.add(row)
            session.commit()

    def get_dashboard(
        self, period: MetricsPeriod, scope: str | None = None
    ) -> MetricsDashboard:
        visits, titles = self._load_visits(period, scope)
        if not visits:
            return MetricsDashboard(period=period)

        total_views = sum(v.views for v in visits)
        unique_visitors = len({v.visitor_hash for v in visits})
        avg_dwell_sec = round(sum(v.dwell_sec for v in visits) / len(visits), 2)
        bounce_rate = round(sum(1 for v in visits if v.is_bounce) / len(visits), 4)

        by_date: dict[str, list[_VisitAggregate]] = defaultdict(list)
        by_section: dict[str, list[_VisitAggregate]] = defaultdict(list)
        for visit in visits:
            by_date[visit.date_str].append(visit)
            by_section[visit.content_type].append(visit)

        daily_traffic = [
            DailyTrafficPoint(
                date=date_str,
                views=sum(v.views for v in day_visits),
                unique_visitors=len({v.visitor_hash for v in day_visits}),
                avg_dwell_sec=round(sum(v.dwell_sec for v in day_visits) / len(day_visits), 2),
            )
            for date_str, day_visits in sorted(by_date.items(), key=lambda kv: kv[0])
        ]

        section_breakdown = [
            SectionMetricBreakdown(
                content_type=content_type,
                views=sum(v.views for v in sec_visits),
                unique_visitors=len({v.visitor_hash for v in sec_visits}),
                avg_dwell_sec=round(sum(v.dwell_sec for v in sec_visits) / len(sec_visits), 2),
                bounce_rate=round(sum(1 for v in sec_visits if v.is_bounce) / len(sec_visits), 4),
            )
            for content_type, sec_visits in by_section.items()
        ]
        section_breakdown.sort(key=lambda item: (-item.views, item.content_type))

        top_content = self._build_content_rows(visits, titles)

        return MetricsDashboard(
            period=period,
            total_views=total_views,
            unique_visitors=unique_visitors,
            avg_dwell_sec=avg_dwell_sec,
            bounce_rate=bounce_rate,
            daily_traffic=daily_traffic,
            section_breakdown=section_breakdown,
            top_content=top_content,
        )

    def export_csv_rows(
        self, period: MetricsPeriod, scope: str | None = None
    ) -> list[dict[str, str | int | float | None]]:
        visits, titles = self._load_visits(period, scope)
        rows = self._build_content_rows(visits, titles)
        return [
            {
                "content_type": row.content_type,
                "content_slug": row.content_slug,
                "title": row.title,
                "views": row.views,
                "unique_visitors": row.unique_visitors,
                "avg_dwell_sec": row.avg_dwell_sec,
                "bounce_rate": row.bounce_rate,
            }
            for row in rows
        ]

    def _load_visits(
        self, period: MetricsPeriod, scope: str | None
    ) -> tuple[list[_VisitAggregate], dict[tuple[str, str], str]]:
        cutoff = datetime.now(timezone.utc) - timedelta(days=period.days())
        with self._session_factory() as session:
            stmt = select(TelemetryEventModel).where(TelemetryEventModel.created_at >= cutoff)
            if scope:
                stmt = stmt.where(TelemetryEventModel.content_type == scope)
            stmt = stmt.order_by(TelemetryEventModel.created_at.asc())
            events = [
                row
                for row in session.scalars(stmt)
                if _require_utc(row.created_at) >= cutoff
            ]
            titles = self._load_title_lookup(session)

        grouped: dict[tuple[str, str, str], list[TelemetryEventModel]] = defaultdict(list)
        for ev in events:
            grouped[(ev.session_id, ev.content_type, ev.content_slug)].append(ev)

        visits: list[_VisitAggregate] = []
        for (session_id, content_type, content_slug), visit_events in grouped.items():
            pageview_count = sum(1 for ev in visit_events if ev.event_type == "pageview")
            views = pageview_count if pageview_count > 0 else 1
            dwell_sec = max(ev.dwell_time_sec for ev in visit_events)
            is_bounce = all(ev.is_bounce for ev in visit_events)
            first_ts = _require_utc(visit_events[0].created_at)
            visits.append(
                _VisitAggregate(
                    session_id=session_id,
                    content_type=content_type,
                    content_slug=content_slug,
                    visitor_hash=visit_events[0].visitor_hash,
                    views=views,
                    dwell_sec=dwell_sec,
                    is_bounce=is_bounce,
                    date_str=first_ts.strftime("%Y-%m-%d"),
                )
            )
        return visits, titles

    @staticmethod
    def _load_title_lookup(session: Session) -> dict[tuple[str, str], str]:
        titles: dict[tuple[str, str], str] = {}
        for slug, title in session.execute(select(BlogPostModel.slug, BlogPostModel.title)):
            titles[("blog", slug)] = title
        for slug, title in session.execute(select(ProjectModel.slug, ProjectModel.title)):
            titles[("project", slug)] = title
        for slug, title in session.execute(select(EventModel.slug, EventModel.title)):
            titles[("event", slug)] = title
        return titles

    @staticmethod
    def _build_content_rows(
        visits: list[_VisitAggregate], titles: dict[tuple[str, str], str]
    ) -> list[ContentMetricRow]:
        by_content: dict[tuple[str, str], list[_VisitAggregate]] = defaultdict(list)
        for visit in visits:
            by_content[(visit.content_type, visit.content_slug)].append(visit)

        rows: list[ContentMetricRow] = []
        for (content_type, content_slug), content_visits in by_content.items():
            fallback_title = "Landing" if content_type == "landing" and not content_slug else content_slug
            title = titles.get((content_type, content_slug), fallback_title)
            rows.append(
                ContentMetricRow(
                    content_type=content_type,
                    content_slug=content_slug,
                    title=title,
                    views=sum(v.views for v in content_visits),
                    unique_visitors=len({v.visitor_hash for v in content_visits}),
                    avg_dwell_sec=round(
                        sum(v.dwell_sec for v in content_visits) / len(content_visits), 2
                    ),
                    bounce_rate=round(
                        sum(1 for v in content_visits if v.is_bounce) / len(content_visits), 4
                    ),
                )
            )
        rows.sort(
            key=lambda row: (-row.views, -row.unique_visitors, row.content_type, row.content_slug)
        )
        return rows
