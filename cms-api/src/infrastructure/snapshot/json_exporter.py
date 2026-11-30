from __future__ import annotations

import json
import os
from pathlib import Path
import tempfile
from typing import Any


def _atomic_write_json(target_path: Path, data: Any) -> str:
    target_path.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    fd, tmp_name = tempfile.mkstemp(
        prefix=f".{target_path.name}.",
        suffix=".tmp",
        dir=str(target_path.parent),
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(serialized)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_name, target_path)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise
    return str(target_path)


class FilesystemSnapshotExporter:
    """Atomic static JSON snapshot exporter for portfolio and blog fallback data."""

    def __init__(self, data_dir: Path) -> None:
        self._data_dir = Path(data_dir).resolve()

    def export_portfolio(self, payload: dict[str, Any]) -> str:
        return _atomic_write_json(self._data_dir / "portfolio.json", payload)

    def export_blog_posts(self, posts: list[dict[str, Any]]) -> str:
        return _atomic_write_json(self._data_dir / "blog-posts.json", posts)
