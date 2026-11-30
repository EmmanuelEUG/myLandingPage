"""Integration tests for the CMS API HTTP entry-point layer.

Each test function creates its own isolated TestClient backed by an in-memory
SQLite database, ensuring full isolation between test cases.
"""
from __future__ import annotations

import os
import struct
import zlib
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient


# ---------------------------------------------------------------------------
# Minimal valid PNG bytes (1×1 pixel, red)
# ---------------------------------------------------------------------------

def _make_minimal_png() -> bytes:
    """Return a valid 1×1 red PNG as bytes."""

    def _chunk(tag: bytes, data: bytes) -> bytes:
        length = struct.pack(">I", len(data))
        crc = struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        return length + tag + data + crc

    signature = b"\x89PNG\r\n\x1a\n"
    ihdr_data = struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)
    ihdr = _chunk(b"IHDR", ihdr_data)
    raw_row = b"\x00\xFF\x00\x00"  # filter byte + R G B (red pixel)
    compressed = zlib.compress(raw_row)
    idat = _chunk(b"IDAT", compressed)
    iend = _chunk(b"IEND", b"")
    return signature + ihdr + idat + iend


MINIMAL_PNG = _make_minimal_png()


# ---------------------------------------------------------------------------
# Fixture helpers
# ---------------------------------------------------------------------------

def _make_client(tmp_path: Path, *, allow_registration: bool = True, cors_origins: str = "http://localhost:5173,http://127.0.0.1:5500") -> TestClient:
    """Create a fresh FastAPI TestClient with an isolated per-test SQLite DB."""
    media_dir = tmp_path / "uploads"
    media_dir.mkdir(parents=True, exist_ok=True)
    data_dir = tmp_path / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    db_path = tmp_path / "test.db"

    from infrastructure.config import CmsSettings
    import main as main_mod

    settings = CmsSettings(
        database_url=f"sqlite:///{db_path}",
        jwt_secret="test-secret-at-least-32-chars-long!!",
        admin_email="admin@test.com",
        admin_password="adminpassword123",
        allow_registration=allow_registration,
        media_root=str(media_dir),
        data_dir=str(data_dir),
        telemetry_salt="test-salt",
        media_backend="local",
        cors_origins=cors_origins,
    )
    app = main_mod.create_app(settings=settings)
    return TestClient(app, raise_server_exceptions=False)


def _login(client: TestClient, email: str = "admin@test.com", password: str = "adminpassword123") -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, f"Login failed: {resp.text}"
    return resp.json()["access_token"]


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


def test_health_endpoint(tmp_path: Path) -> None:
    client = _make_client(tmp_path)
    with client:
        resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"


def test_register_forbidden_by_default(tmp_path: Path) -> None:
    """With CMS_ALLOW_REGISTRATION=false, POST /register must return 403 problem+json."""
    client = _make_client(tmp_path, allow_registration=False)

    with client:
        resp = client.post(
            "/api/v1/auth/register",
            json={"email": "new@example.com", "username": "newuser", "password": "password123"},
        )

    assert resp.status_code == 403
    assert "problem" in resp.headers.get("content-type", "")
    body = resp.json()
    assert body["status"] == 403


def test_auth_login_me_flow(tmp_path: Path) -> None:
    client = _make_client(tmp_path)
    with client:
        # Login
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "admin@test.com", "password": "adminpassword123"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "access_token" in data
        token = data["access_token"]

        # /me with valid token
        resp_me = client.get("/api/v1/auth/me", headers=_auth_headers(token))
        assert resp_me.status_code == 200
        me_data = resp_me.json()
        assert me_data["email"] == "admin@test.com"
        assert "password_hash" not in me_data

        # /me without token → 401 problem+json
        resp_unauth = client.get("/api/v1/auth/me")
        assert resp_unauth.status_code == 401
        assert "problem" in resp_unauth.headers.get("content-type", "")
        assert resp_unauth.json()["status"] == 401


def test_public_portfolio_endpoint(tmp_path: Path) -> None:
    client = _make_client(tmp_path)
    with client:
        resp = client.get("/api/v1/portfolio")
    assert resp.status_code == 200
    body = resp.json()
    assert "profile" in body
    assert "skills" in body
    assert "projects" in body


def test_public_posts_endpoints(tmp_path: Path) -> None:
    client = _make_client(tmp_path)
    with client:
        token = _login(client)
        hdrs = _auth_headers(token)

        # Create a published post
        post_data = {
            "title": "My Test Post",
            "slug": "my-test-post",
            "excerpt": "A test post.",
            "content_markdown": "# Hello",
            "status": "published",
        }
        create_resp = client.post("/api/v1/admin/posts", json=post_data, headers=hdrs)
        assert create_resp.status_code == 201

        # Public list
        list_resp = client.get("/api/v1/posts")
        assert list_resp.status_code == 200
        posts = list_resp.json()
        assert isinstance(posts, list)
        slugs = [p["slug"] for p in posts]
        assert "my-test-post" in slugs

        # Public get by slug
        get_resp = client.get("/api/v1/posts/my-test-post")
        assert get_resp.status_code == 200
        assert get_resp.json()["slug"] == "my-test-post"

        # Unknown slug → 404 problem+json
        not_found = client.get("/api/v1/posts/does-not-exist")
        assert not_found.status_code == 404
        assert "problem" in not_found.headers.get("content-type", "")


def test_admin_post_crud_and_lifecycle(tmp_path: Path) -> None:
    client = _make_client(tmp_path)
    with client:
        token = _login(client)
        hdrs = _auth_headers(token)

        # Create draft post
        create_resp = client.post(
            "/api/v1/admin/posts",
            json={"title": "Draft Post", "slug": "draft-post", "status": "draft"},
            headers=hdrs,
        )
        assert create_resp.status_code == 201
        post = create_resp.json()
        post_id = post["id"]
        assert post["status"] == "draft"

        # List as admin → draft appears
        list_resp = client.get("/api/v1/admin/posts", headers=hdrs)
        assert list_resp.status_code == 200
        ids = [p["id"] for p in list_resp.json()]
        assert post_id in ids

        # Publish via PATCH status
        patch_resp = client.patch(
            f"/api/v1/admin/posts/{post_id}/status",
            json={"status": "published"},
            headers=hdrs,
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["status"] == "published"

        # Now visible in public list
        pub_list = client.get("/api/v1/posts")
        pub_slugs = [p["slug"] for p in pub_list.json()]
        assert "draft-post" in pub_slugs

        # Archive it
        archive_resp = client.patch(
            f"/api/v1/admin/posts/{post_id}/status",
            json={"status": "archived"},
            headers=hdrs,
        )
        assert archive_resp.status_code == 200

        # No longer visible in public endpoint
        pub_after = client.get("/api/v1/posts/draft-post")
        assert pub_after.status_code == 404

        # Delete
        del_resp = client.delete(f"/api/v1/admin/posts/{post_id}", headers=hdrs)
        assert del_resp.status_code == 204


def test_admin_landing_crud_and_reorder(tmp_path: Path) -> None:
    client = _make_client(tmp_path)
    with client:
        token = _login(client)
        hdrs = _auth_headers(token)

        # Count initial skills
        portfolio_before = client.get("/api/v1/portfolio").json()
        initial_count = len(portfolio_before["skills"])

        # Add a skill
        add_resp = client.post(
            "/api/v1/admin/landing/skills",
            json={"name": "TestSkill", "category_label": "TEST", "visible": True},
            headers=hdrs,
        )
        assert add_resp.status_code == 201
        skill = add_resp.json()
        skill_id = skill["id"]

        # Add another skill
        add_resp2 = client.post(
            "/api/v1/admin/landing/skills",
            json={"name": "TestSkill2", "category_label": "TEST2", "visible": True},
            headers=hdrs,
        )
        assert add_resp2.status_code == 201
        skill2 = add_resp2.json()
        skill2_id = skill2["id"]

        # Reorder
        reorder_resp = client.patch(
            "/api/v1/admin/landing/skills/reorder",
            json={"ordered_ids": [skill2_id, skill_id]},
            headers=hdrs,
        )
        assert reorder_resp.status_code == 200

        # Update skill
        update_resp = client.put(
            f"/api/v1/admin/landing/skills/{skill_id}",
            json={"name": "UpdatedSkill", "category_label": "UPDATED"},
            headers=hdrs,
        )
        assert update_resp.status_code == 200

        # Delete skill
        del_resp = client.delete(f"/api/v1/admin/landing/skills/{skill_id}", headers=hdrs)
        assert del_resp.status_code == 204

        # Verify count via portfolio
        portfolio_after = client.get("/api/v1/portfolio").json()
        # Initial + 1 remaining (skill2)
        assert len(portfolio_after["skills"]) == initial_count + 1


def test_admin_media_upload_serve_and_delete(tmp_path: Path) -> None:
    client = _make_client(tmp_path)
    with client:
        token = _login(client)
        hdrs = _auth_headers(token)

        # Upload valid PNG
        upload_resp = client.post(
            "/api/v1/admin/media",
            files={"file": ("test.png", MINIMAL_PNG, "image/png")},
            headers=hdrs,
        )
        assert upload_resp.status_code == 201
        asset = upload_resp.json()
        assert "public_url" in asset
        assert "id" in asset
        asset_id = asset["id"]
        public_url = asset["public_url"]

        # Serve via /media/...
        # public_url is like /media/YYYY/MM/filename.png
        media_path = public_url  # e.g. /media/2026/11/abc123.png
        serve_resp = client.get(media_path)
        assert serve_resp.status_code == 200
        assert serve_resp.content == MINIMAL_PNG

        # Upload invalid content (SVG declared as image/png) → 415
        svg_content = b"<svg></svg>"
        bad_resp = client.post(
            "/api/v1/admin/media",
            files={"file": ("test.svg", svg_content, "image/png")},
            headers=hdrs,
        )
        assert bad_resp.status_code == 415
        assert "problem" in bad_resp.headers.get("content-type", "")

        # Delete the asset
        del_resp = client.delete(f"/api/v1/admin/media/{asset_id}", headers=hdrs)
        assert del_resp.status_code == 204

        # After delete, media is no longer served
        serve_after = client.get(media_path)
        assert serve_after.status_code == 404


def test_telemetry_collect_and_metrics(tmp_path: Path) -> None:
    client = _make_client(tmp_path)
    with client:
        token = _login(client)
        hdrs = _auth_headers(token)

        # Collect a pageview
        pv_resp = client.post(
            "/api/v1/telemetry/collect",
            json={
                "page_path": "/blog/test-post",
                "content_type": "blog",
                "content_slug": "test-post",
                "session_id": "sess-001",
                "event_type": "pageview",
                "dwell_time_sec": 0,
                "is_bounce": True,
            },
        )
        assert pv_resp.status_code == 202
        assert pv_resp.json()["status"] == "recorded"

        # Collect a dwell event
        dwell_resp = client.post(
            "/api/v1/telemetry/collect",
            json={
                "page_path": "/blog/test-post",
                "content_type": "blog",
                "content_slug": "test-post",
                "session_id": "sess-001",
                "event_type": "dwell",
                "dwell_time_sec": 30,
                "is_bounce": False,
            },
        )
        assert dwell_resp.status_code == 202

        # Get metrics dashboard
        metrics_resp = client.get("/api/v1/admin/metrics?period=1d", headers=hdrs)
        assert metrics_resp.status_code == 200
        dashboard = metrics_resp.json()
        assert "total_views" in dashboard
        assert dashboard["total_views"] >= 1

        # Export CSV
        csv_resp = client.get("/api/v1/admin/metrics/export.csv", headers=hdrs)
        assert csv_resp.status_code == 200
        assert csv_resp.headers["content-type"].startswith("text/csv")
        csv_text = csv_resp.text
        # Must have header row
        assert "content_type" in csv_text
        assert "views" in csv_text


def test_snapshot_sync(tmp_path: Path) -> None:
    client = _make_client(tmp_path)
    with client:
        token = _login(client)
        hdrs = _auth_headers(token)

        sync_resp = client.post("/api/v1/admin/snapshot/sync", headers=hdrs)
        assert sync_resp.status_code == 200
        result = sync_resp.json()
        assert "portfolio_snapshot" in result
        assert "blog_posts_snapshot" in result

        # Verify the portfolio.json was actually written
        portfolio_path = Path(result["portfolio_snapshot"])
        assert portfolio_path.exists()
        assert portfolio_path.stat().st_size > 0


def test_public_posts_filters_cors_and_partial_put_and_oversized_upload(tmp_path: Path) -> None:
    client = _make_client(tmp_path, cors_origins="http://localhost:5173")
    with client:
        # CORS allowed vs disallowed origin
        allowed_resp = client.get("/api/v1/health", headers={"Origin": "http://localhost:5173"})
        assert allowed_resp.headers.get("access-control-allow-origin") == "http://localhost:5173"
        disallowed_resp = client.get("/api/v1/health", headers={"Origin": "https://evil.example"})
        assert "access-control-allow-origin" not in disallowed_resp.headers

        token = _login(client)
        hdrs = _auth_headers(token)

        # Create published posts with category & tags
        client.post(
            "/api/v1/admin/posts",
            json={
                "title": "Rust Systems",
                "slug": "rust-systems",
                "category": "Systems",
                "tags": ["rust", "ffi"],
                "status": "published",
            },
            headers=hdrs,
        )
        client.post(
            "/api/v1/admin/posts",
            json={
                "title": "React Galaxy",
                "slug": "react-galaxy",
                "category": "Frontend",
                "tags": ["react"],
                "status": "published",
            },
            headers=hdrs,
        )

        # Filter by category, tag, and q
        cat_posts = client.get("/api/v1/posts?category=Systems").json()
        assert [p["slug"] for p in cat_posts] == ["rust-systems"]
        tag_posts = client.get("/api/v1/posts?tag=ffi").json()
        assert [p["slug"] for p in tag_posts] == ["rust-systems"]
        q_posts = client.get("/api/v1/posts?q=Galaxy").json()
        assert [p["slug"] for p in q_posts] == ["react-galaxy"]

        # Partial PUT on skill preserves existing icon_url and sort_order
        created = client.post(
            "/api/v1/admin/landing/skills",
            json={
                "name": "Kotlin",
                "category_label": "ANDROID",
                "icon_url": "./img/logo-kotlin.svg",
                "sort_order": 9,
            },
            headers=hdrs,
        ).json()
        updated = client.put(
            f"/api/v1/admin/landing/skills/{created['id']}",
            json={"name": "Kotlin 2.1"},
            headers=hdrs,
        ).json()
        assert updated["name"] == "Kotlin 2.1"
        assert updated["icon_url"] == "./img/logo-kotlin.svg"
        assert updated["sort_order"] == 9

        # Oversized upload (> 5 MB) returns 413 problem+json
        oversized = b"\x89PNG\r\n\x1a\n" + (b"0" * (5 * 1024 * 1024))
        over_resp = client.post(
            "/api/v1/admin/media",
            files={"file": ("huge.png", oversized, "image/png")},
            headers=hdrs,
        )
        assert over_resp.status_code == 413
        assert "problem" in over_resp.headers.get("content-type", "")


def test_auth_change_password_flow(tmp_path: Path) -> None:
    client = _make_client(tmp_path)
    with client:
        token = _login(client)
        hdrs = _auth_headers(token)

        bad_resp = client.patch(
            "/api/v1/auth/password",
            json={"current_password": "wrongpassword", "new_password": "NewPassword99!"},
            headers=hdrs,
        )
        assert bad_resp.status_code == 401

        ok_resp = client.patch(
            "/api/v1/auth/password",
            json={"current_password": "adminpassword123", "new_password": "NewPassword99!"},
            headers=hdrs,
        )
        assert ok_resp.status_code == 200
        assert ok_resp.json()["status"] == "password_updated"

        # Old password rejected, new password accepted
        old_login = client.post(
            "/api/v1/auth/login",
            json={"email": "admin@test.com", "password": "adminpassword123"},
        )
        assert old_login.status_code == 401

        new_token = _login(client, "admin@test.com", "NewPassword99!")
        assert new_token
