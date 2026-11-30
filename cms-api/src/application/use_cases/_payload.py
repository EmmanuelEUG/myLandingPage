from __future__ import annotations

from typing import Any


def pick_str(payload: dict[str, Any], key: str, fallback: str = "") -> str:
    """Return string value for key, falling back when key is missing or explicitly None."""
    value = payload.get(key)
    return fallback if value is None else str(value)


def pick_bool(payload: dict[str, Any], key: str, fallback: bool) -> bool:
    """Return bool value for key, falling back when key is missing or explicitly None."""
    value = payload.get(key)
    return fallback if value is None else bool(value)


def pick_str_list(
    payload: dict[str, Any], key: str, fallback: list[str] | None = None
) -> list[str]:
    """Return list of strings for key, falling back when key is missing or None."""
    value = payload.get(key)
    if value is None:
        return list(fallback or [])
    return [str(item) for item in value]
