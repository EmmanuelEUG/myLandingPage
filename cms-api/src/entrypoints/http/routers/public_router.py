"""Public (unauthenticated) API router."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import JSONResponse

from application.use_cases.landing import GetEventBySlug, GetProjectBySlug, GetPublicPortfolio
from application.use_cases.metrics import CollectTelemetry
from application.use_cases.posts import GetPublicPost, ListPublicPosts
from dataclasses import asdict
from entrypoints.http.dependencies import (
    get_landing_repo,
    get_post_repo,
    get_telemetry_repo,
    get_telemetry_hasher,
)
from entrypoints.http.schemas import TelemetryCollectRequest, serialize_post

public_router = APIRouter(prefix="/api/v1")
NO_STORE_HEADERS = {"Cache-Control": "no-store, no-cache, must-revalidate, max-age=0"}


@public_router.get("/health")
async def health() -> JSONResponse:
    return JSONResponse(content={"status": "ok", "version": "1.0.0"}, headers=NO_STORE_HEADERS)


@public_router.get("/portfolio")
async def get_portfolio(
    landing_repo=Depends(get_landing_repo),
    post_repo=Depends(get_post_repo),
) -> JSONResponse:
    result = GetPublicPortfolio(landing_repo=landing_repo, post_repo=post_repo).execute()
    return JSONResponse(content=result, headers=NO_STORE_HEADERS)


@public_router.get("/posts")
async def list_posts(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    category: str | None = None,
    tag: str | None = None,
    q: str | None = None,
    post_repo=Depends(get_post_repo),
) -> JSONResponse:
    if category or tag or q:
        all_published = ListPublicPosts(post_repo=post_repo).execute(limit=200, offset=0)
        cat_norm = (category or "").strip().lower()
        tag_norm = (tag or "").strip().lower()
        q_norm = (q or "").strip().lower()
        filtered = []
        for p in all_published:
            if cat_norm and (p.category or "").strip().lower() != cat_norm:
                continue
            if tag_norm and tag_norm not in [t.strip().lower() for t in p.tags]:
                continue
            if q_norm:
                haystack = " ".join(
                    [p.title or "", p.excerpt or "", p.category or "", *p.tags]
                ).lower()
                if q_norm not in haystack:
                    continue
            filtered.append(p)
        posts = filtered[offset : offset + limit]
    else:
        posts = ListPublicPosts(post_repo=post_repo).execute(limit=limit, offset=offset)
    return JSONResponse(content=[serialize_post(p) for p in posts], headers=NO_STORE_HEADERS)


@public_router.get("/posts/{slug}")
async def get_post(
    slug: str,
    post_repo=Depends(get_post_repo),
) -> JSONResponse:
    post = GetPublicPost(post_repo=post_repo).execute(slug)
    return JSONResponse(content=serialize_post(post), headers=NO_STORE_HEADERS)


@public_router.get("/projects/{slug}")
async def get_project(
    slug: str,
    landing_repo=Depends(get_landing_repo),
) -> JSONResponse:
    project = GetProjectBySlug(landing_repo=landing_repo).execute(slug)
    return JSONResponse(content=asdict(project), headers=NO_STORE_HEADERS)


@public_router.get("/events/{slug}")
async def get_event(
    slug: str,
    landing_repo=Depends(get_landing_repo),
) -> JSONResponse:
    event = GetEventBySlug(landing_repo=landing_repo).execute(slug)
    return JSONResponse(content=asdict(event), headers=NO_STORE_HEADERS)


@public_router.post("/telemetry/collect", status_code=status.HTTP_202_ACCEPTED)
async def collect_telemetry(
    body: TelemetryCollectRequest,
    request: Request,
    telemetry_repo=Depends(get_telemetry_repo),
    telemetry_hasher=Depends(get_telemetry_hasher),
) -> JSONResponse:
    visitor_raw = request.client.host if request.client else ""
    CollectTelemetry(
        telemetry_repo=telemetry_repo,
        telemetry_hasher=telemetry_hasher,
    ).execute(body.model_dump(), visitor_raw=visitor_raw)
    return JSONResponse(content={"status": "recorded"}, status_code=status.HTTP_202_ACCEPTED)
