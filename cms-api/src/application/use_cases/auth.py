from __future__ import annotations

from dataclasses import dataclass
from typing import Any
from uuid import uuid4

from application.ports import PasswordHasherPort, TokenServicePort, UserRepositoryPort
from domain.entities import User, UserRole
from domain.errors import (
    ConflictError,
    ForbiddenError,
    UnauthorizedError,
    ValidationDomainError,
)


def _auth_response(user: User, token_service: TokenServicePort) -> dict[str, Any]:
    token = token_service.create_token(user.id, user.role.value)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user,
    }


@dataclass(slots=True)
class LoginUser:
    """Authenticate an active CMS operator and issue a bearer token."""

    user_repo: UserRepositoryPort
    password_hasher: PasswordHasherPort
    token_service: TokenServicePort

    def execute(self, email: str, password: str) -> dict[str, Any]:
        normalized_email = (email or "").strip().lower()
        if not normalized_email or not password:
            raise UnauthorizedError("Invalid credentials.")

        user = self.user_repo.get_by_email(normalized_email)
        if (
            user is None
            or not user.is_active
            or not self.password_hasher.verify_password(password, user.password_hash)
        ):
            raise UnauthorizedError("Invalid credentials.")

        return _auth_response(user, self.token_service)


@dataclass(slots=True)
class RegisterUser:
    """Register a new editor account when public registration is enabled."""

    user_repo: UserRepositoryPort
    password_hasher: PasswordHasherPort
    token_service: TokenServicePort
    allow_registration: bool = False

    def execute(
        self,
        email: str,
        username: str,
        password: str,
        display_name: str = "",
    ) -> dict[str, Any]:
        if not self.allow_registration:
            raise ForbiddenError("Public registration is disabled.")

        if not isinstance(password, str) or len(password) < 8:
            raise ValidationDomainError("Password must be at least 8 characters long.")

        normalized_email = (email or "").strip().lower()
        if self.user_repo.get_by_email(normalized_email) is not None:
            raise ConflictError(f"Email '{normalized_email}' is already registered.")

        password_hash = self.password_hasher.hash_password(password)
        user = User(
            id=uuid4().hex,
            email=normalized_email,
            username=(username or "").strip(),
            display_name=(display_name or "").strip(),
            password_hash=password_hash,
            role=UserRole.EDITOR,
        )
        saved_user = self.user_repo.save(user)
        return _auth_response(saved_user, self.token_service)


@dataclass(slots=True)
class GetCurrentUser:
    """Resolve and validate the currently authenticated active user from a token."""

    user_repo: UserRepositoryPort
    token_service: TokenServicePort

    def execute(self, token: str) -> User:
        if not isinstance(token, str) or not token.strip():
            raise UnauthorizedError("Missing authentication token.")

        claims = self.token_service.decode_token(token)
        subject = claims.get("sub") if isinstance(claims, dict) else None
        if not isinstance(subject, str) or not subject.strip():
            raise UnauthorizedError("Invalid authentication token subject.")

        user = self.user_repo.get_by_id(subject)
        if user is None or not user.is_active:
            raise UnauthorizedError("Authenticated user not found or inactive.")

        return user
