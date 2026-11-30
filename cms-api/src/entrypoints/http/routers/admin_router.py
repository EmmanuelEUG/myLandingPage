"""Admin (authenticated) API router."""
from __future__ import annotations

from dataclasses import asdict
from typing import Annotated

from fastapi import APIRouter, Depends, Query, UploadFile, status
from fastapi.responses import JSONResponse, StreamingResponse

from application.use_cases.landing import (
    DeleteSectionItem,
    GetPublicPortfolio,
    ReorderSectionItems,
    UpdateProfile,
    UpsertSectionItem,
)
from application.use_cases.media import DeleteMediaAsset, ListMediaAssets, UploadMediaAsset
from application.use_cases.metrics import ExportMetricsCsv, GetMetricsDashboard
from application.use_cases.posts import (
    DeletePost,
    ListAdminPosts,
    TransitionPostStatus,
    UpsertPost,
)
from application.use_cases.landing import SyncStaticSnapshots
from domain.errors import NotFoundError
from entrypoints.http.dependencies import (
    get_landing_repo,
    get_media_repo,
    get_media_storage,
    get_post_repo,
    get_snapshot_exporter,
    get_telemetry_repo,
    require_admin,
)
from entrypoints.http.schemas import (
    ReorderRequest,
    TransitionStatusRequest,
    UpdateProfileRequest,
    UpsertPostRequest,
    UpsertSectionItemRequest,
    serialize_dashboard,
    serialize_media_asset,
    serialize_post,
)

admin_router = APIRouter(prefix="/api/v1/admin", dependencies=[Depends(require_admin)])


# ---------------------------------------------------------------------------
# Posts
# ---------------------------------------------------------------------------


@admin_router.get("/posts")
async def list_admin_posts(
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
    status_filter: Annotated[str | None, Query(alias="status")] = None,
    post_repo=Depends(get_post_repo),
) -> JSONResponse:
    posts = ListAdminPosts(post_repo=post_repo).execute(
        limit=limit, offset=offset, status=status_filter
    )
    return JSONResponse(content=[serialize_post(p) for p in posts])


@admin_router.post("/posts", status_code=status.HTTP_201_CREATED)
async def create_post(
    body: UpsertPostRequest,
    post_repo=Depends(get_post_repo),
) -> JSONResponse:
    post = UpsertPost(post_repo=post_repo).execute(body.model_dump(exclude_unset=True))
    return JSONResponse(content=serialize_post(post), status_code=status.HTTP_201_CREATED)


@admin_router.get("/posts/{post_id}")
async def get_post_by_id(
    post_id: str,
    post_repo=Depends(get_post_repo),
) -> JSONResponse:
    post = post_repo.get_by_id(post_id)
    if post is None:
        raise NotFoundError(f"Post '{post_id}' not found.")
    return JSONResponse(content=serialize_post(post))


@admin_router.put("/posts/{post_id}")
async def update_post(
    post_id: str,
    body: UpsertPostRequest,
    post_repo=Depends(get_post_repo),
) -> JSONResponse:
    post = UpsertPost(post_repo=post_repo).execute(
        body.model_dump(exclude_unset=True), post_id=post_id
    )
    return JSONResponse(content=serialize_post(post))


@admin_router.patch("/posts/{post_id}/status")
async def transition_post_status(
    post_id: str,
    body: TransitionStatusRequest,
    post_repo=Depends(get_post_repo),
) -> JSONResponse:
    post = TransitionPostStatus(post_repo=post_repo).execute(post_id, body.status)
    return JSONResponse(content=serialize_post(post))


@admin_router.delete("/posts/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_post(
    post_id: str,
    post_repo=Depends(get_post_repo),
) -> None:
    DeletePost(post_repo=post_repo).execute(post_id)


# ---------------------------------------------------------------------------
# Landing
# ---------------------------------------------------------------------------


@admin_router.get("/landing")
async def get_admin_landing(
    landing_repo=Depends(get_landing_repo),
    post_repo=Depends(get_post_repo),
) -> JSONResponse:
    result = GetPublicPortfolio(landing_repo=landing_repo, post_repo=post_repo).execute(
        include_hidden=True
    )
    return JSONResponse(content=result)


@admin_router.put("/landing/profile")
async def update_profile(
    body: UpdateProfileRequest,
    landing_repo=Depends(get_landing_repo),
) -> JSONResponse:
    profile = UpdateProfile(landing_repo=landing_repo).execute(body.model_dump(exclude_unset=True))
    return JSONResponse(content=asdict(profile))


@admin_router.post("/landing/{section}", status_code=status.HTTP_201_CREATED)
async def create_section_item(
    section: str,
    body: UpsertSectionItemRequest,
    landing_repo=Depends(get_landing_repo),
) -> JSONResponse:
    item = UpsertSectionItem(landing_repo=landing_repo).execute(
        section, body.model_dump(exclude_unset=True)
    )
    return JSONResponse(content=asdict(item), status_code=status.HTTP_201_CREATED)


@admin_router.put("/landing/{section}/{item_id}")
async def update_section_item(
    section: str,
    item_id: str,
    body: UpsertSectionItemRequest,
    landing_repo=Depends(get_landing_repo),
) -> JSONResponse:
    item = UpsertSectionItem(landing_repo=landing_repo).execute(
        section, body.model_dump(exclude_unset=True), item_id=item_id
    )
    return JSONResponse(content=asdict(item))


@admin_router.delete("/landing/{section}/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_section_item(
    section: str,
    item_id: str,
    landing_repo=Depends(get_landing_repo),
) -> None:
    DeleteSectionItem(landing_repo=landing_repo).execute(section, item_id)


@admin_router.patch("/landing/{section}/reorder")
async def reorder_section(
    section: str,
    body: ReorderRequest,
    landing_repo=Depends(get_landing_repo),
) -> JSONResponse:
    ReorderSectionItems(landing_repo=landing_repo).execute(section, body.ordered_ids)
    return JSONResponse(content={"status": "reordered"})


# ---------------------------------------------------------------------------
# Media
# ---------------------------------------------------------------------------


@admin_router.get("/media")
async def list_media(
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
    media_repo=Depends(get_media_repo),
) -> JSONResponse:
    assets = ListMediaAssets(media_repo=media_repo).execute(limit=limit, offset=offset)
    return JSONResponse(content=[serialize_media_asset(a) for a in assets])


@admin_router.post("/media", status_code=status.HTTP_201_CREATED)
async def upload_media(
    file: UploadFile,
    media_repo=Depends(get_media_repo),
    media_storage=Depends(get_media_storage),
) -> JSONResponse:
    content = await file.read()
    asset = UploadMediaAsset(
        media_repo=media_repo,
        media_storage=media_storage,
    ).execute(file.filename or "", content, file.content_type or "")
    return JSONResponse(
        content=serialize_media_asset(asset),
        status_code=status.HTTP_201_CREATED,
    )


@admin_router.delete("/media/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_media(
    asset_id: str,
    media_repo=Depends(get_media_repo),
    media_storage=Depends(get_media_storage),
) -> None:
    DeleteMediaAsset(media_repo=media_repo, media_storage=media_storage).execute(asset_id)


# ---------------------------------------------------------------------------
# Metrics
# ---------------------------------------------------------------------------


@admin_router.get("/metrics")
async def get_metrics(
    period: str = "30d",
    scope: str | None = None,
    telemetry_repo=Depends(get_telemetry_repo),
) -> JSONResponse:
    dashboard = GetMetricsDashboard(telemetry_repo=telemetry_repo).execute(
        period=period, scope=scope
    )
    return JSONResponse(content=serialize_dashboard(dashboard))


@admin_router.get("/metrics/export.csv")
async def export_metrics_csv(
    period: str = "30d",
    scope: str | None = None,
    telemetry_repo=Depends(get_telemetry_repo),
) -> StreamingResponse:
    csv_text = ExportMetricsCsv(telemetry_repo=telemetry_repo).execute(
        period=period, scope=scope
    )
    return StreamingResponse(
        iter([csv_text]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="metrics.csv"'},
    )


# ---------------------------------------------------------------------------
# Snapshot
# ---------------------------------------------------------------------------


@admin_router.post("/snapshot/sync")
async def sync_snapshot(
    landing_repo=Depends(get_landing_repo),
    post_repo=Depends(get_post_repo),
    snapshot_exporter=Depends(get_snapshot_exporter),
) -> JSONResponse:
    result = SyncStaticSnapshots(
        landing_repo=landing_repo,
        post_repo=post_repo,
        snapshot_exporter=snapshot_exporter,
    ).execute()
    return JSONResponse(content=result)
