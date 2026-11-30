from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
import re

from .errors import ValidationDomainError

_SLUG_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
_LATIN_TRANSLATION = str.maketrans(
    {
        "á": "a",
        "à": "a",
        "ä": "a",
        "â": "a",
        "ã": "a",
        "é": "e",
        "è": "e",
        "ë": "e",
        "ê": "e",
        "í": "i",
        "ì": "i",
        "ï": "i",
        "î": "i",
        "ó": "o",
        "ò": "o",
        "ö": "o",
        "ô": "o",
        "õ": "o",
        "ú": "u",
        "ù": "u",
        "ü": "u",
        "û": "u",
        "ñ": "n",
        "ç": "c",
    }
)


@dataclass(frozen=True, slots=True)
class Slug:
    """Validated lowercase kebab-case URL slug."""

    value: str

    def __post_init__(self) -> None:
        if not isinstance(self.value, str) or not _SLUG_PATTERN.fullmatch(self.value):
            raise ValidationDomainError(
                f"Invalid slug '{self.value}': must be non-empty lowercase kebab-case."
            )

    @classmethod
    def from_text(cls, text: str) -> Slug:
        """Normalize arbitrary text into a valid kebab-case Slug."""
        if not isinstance(text, str):
            raise ValidationDomainError("Slug source text must be a string.")
        lowered = text.strip().lower().translate(_LATIN_TRANSLATION)
        normalized = re.sub(r"[^a-z0-9]+", "-", lowered).strip("-")
        if not normalized:
            raise ValidationDomainError("Cannot derive a valid slug from empty or non-alphanumeric text.")
        return cls(normalized)

    def __str__(self) -> str:
        return self.value


class MetricsPeriod(str, Enum):
    """Supported reporting windows for telemetry metrics."""

    ONE_DAY = "1d"
    SEVEN_DAYS = "7d"
    FOURTEEN_DAYS = "14d"
    THIRTY_DAYS = "30d"
    NINETY_DAYS = "90d"
    ONE_YEAR = "1y"

    def days(self) -> int:
        """Return the number of calendar days represented by this period."""
        return _PERIOD_DAYS[self]


_PERIOD_DAYS: dict[MetricsPeriod, int] = {
    MetricsPeriod.ONE_DAY: 1,
    MetricsPeriod.SEVEN_DAYS: 7,
    MetricsPeriod.FOURTEEN_DAYS: 14,
    MetricsPeriod.THIRTY_DAYS: 30,
    MetricsPeriod.NINETY_DAYS: 90,
    MetricsPeriod.ONE_YEAR: 365,
}
