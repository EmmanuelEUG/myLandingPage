from __future__ import annotations

import csv
from dataclasses import dataclass
import io
from typing import Any
from uuid import uuid4

from application.ports import TelemetryHasherPort, TelemetryRepositoryPort
from domain.entities import MetricsDashboard, TelemetryEvent
from domain.errors import ValidationDomainError
from domain.value_objects import MetricsPeriod

from ._payload import pick_bool, pick_str

VALID_METRICS_SCOPES = (None, "", "all", "blog", "project", "event", "landing")
CSV_EXPORT_HEADERS = [
    "content_type",
    "content_slug",
    "title",
    "views",
    "unique_visitors",
    "avg_dwell_sec",
    "bounce_rate",
]
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
_LSTRIP_FORMULA_PREFIXES = ("=", "+", "-", "@")


def _sanitize_csv_cell(
    value: str | int | float | None,
) -> str | int | float | None:
    """Neutralize spreadsheet formula injection in string cells without altering numbers."""
    if isinstance(value, str) and (
        value.startswith(_FORMULA_PREFIXES)
        or value.lstrip().startswith(_LSTRIP_FORMULA_PREFIXES)
    ):
        return f"'{value}"
    return value


def _parse_period_and_scope(
    period: str, scope: str | None
) -> tuple[MetricsPeriod, str | None]:
    try:
        period_obj = MetricsPeriod(period)
    except ValueError as exc:
        raise ValidationDomainError(f"Invalid metrics period '{period}'.") from exc

    if scope not in VALID_METRICS_SCOPES:
        raise ValidationDomainError(f"Invalid metrics scope '{scope}'.")

    normalized_scope = None if scope in (None, "", "all") else scope
    return period_obj, normalized_scope


@dataclass(slots=True)
class CollectTelemetry:
    """Anonymize visitor identifier and record a first-party telemetry event."""

    telemetry_repo: TelemetryRepositoryPort
    telemetry_hasher: TelemetryHasherPort

    def execute(
        self, payload: dict[str, Any], visitor_raw: str = ""
    ) -> TelemetryEvent:
        raw_dwell = payload.get("dwell_time_sec", 0)
        if isinstance(raw_dwell, bool) or not isinstance(raw_dwell, int):
            raise ValidationDomainError("dwell_time_sec must be a non-negative integer.")

        raw_identifier = visitor_raw or pick_str(payload, "visitor_id", "")
        visitor_hash = self.telemetry_hasher.hash_visitor(raw_identifier)

        event = TelemetryEvent(
            id=uuid4().hex,
            page_path=pick_str(payload, "page_path", ""),
            content_type=pick_str(payload, "content_type", ""),
            content_slug=pick_str(payload, "content_slug", ""),
            visitor_hash=visitor_hash,
            session_id=pick_str(payload, "session_id", ""),
            event_type=pick_str(payload, "event_type", "pageview"),
            dwell_time_sec=raw_dwell,
            is_bounce=pick_bool(payload, "is_bounce", True),
            referrer=pick_str(payload, "referrer", ""),
        )
        self.telemetry_repo.record(event)
        return event


@dataclass(slots=True)
class GetMetricsDashboard:
    """Query aggregated telemetry metrics for a reporting period and optional scope."""

    telemetry_repo: TelemetryRepositoryPort

    def execute(
        self, period: str = "30d", scope: str | None = None
    ) -> MetricsDashboard:
        period_obj, normalized_scope = _parse_period_and_scope(period, scope)
        return self.telemetry_repo.get_dashboard(period_obj, scope=normalized_scope)


@dataclass(slots=True)
class ExportMetricsCsv:
    """Export aggregated telemetry metrics rows as an RFC 4180 CSV string."""

    telemetry_repo: TelemetryRepositoryPort

    def execute(self, period: str = "30d", scope: str | None = None) -> str:
        period_obj, normalized_scope = _parse_period_and_scope(period, scope)
        rows = self.telemetry_repo.export_csv_rows(period_obj, scope=normalized_scope)

        buffer = io.StringIO(newline="")
        writer = csv.DictWriter(
            buffer, fieldnames=CSV_EXPORT_HEADERS, extrasaction="ignore"
        )
        writer.writeheader()
        for row in rows:
            sanitized_row = {
                key: _sanitize_csv_cell(val) for key, val in row.items()
            }
            writer.writerow(sanitized_row)
        return buffer.getvalue()
