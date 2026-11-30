from __future__ import annotations


class DomainError(Exception):
    """Base exception for all domain rule and invariant violations."""

    def __init__(self, message: str, *, code: str | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.code = code or self.__class__.__name__


class NotFoundError(DomainError):
    """Raised when a requested domain entity cannot be found."""


class ConflictError(DomainError):
    """Raised when an operation violates a uniqueness or state conflict constraint."""


class ValidationDomainError(DomainError):
    """Raised when domain input or invariant validation fails."""


class UnauthorizedError(DomainError):
    """Raised when authentication credentials are missing or invalid."""


class ForbiddenError(DomainError):
    """Raised when an authenticated actor lacks permission for an action."""


class MediaRejectedError(DomainError):
    """Raised when an uploaded media asset violates MIME, extension, or size rules."""
