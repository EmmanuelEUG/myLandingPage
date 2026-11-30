from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
from typing import Any

import jwt

from domain.errors import UnauthorizedError


class Pbkdf2PasswordHasher:
    """PBKDF2-HMAC-SHA256 password hashing adapter using Python stdlib."""

    def __init__(self, iterations: int = 310_000) -> None:
        self._iterations = iterations

    def hash_password(self, plain: str) -> str:
        salt_hex = secrets.token_hex(16)
        digest = hashlib.pbkdf2_hmac(
            "sha256",
            plain.encode("utf-8"),
            bytes.fromhex(salt_hex),
            self._iterations,
        )
        return f"pbkdf2:sha256:{self._iterations}:{salt_hex}:{digest.hex()}"

    def verify_password(self, plain: str, hashed: str) -> bool:
        try:
            scheme, algo, iter_str, salt_hex, expected_hex = hashed.split(":", 4)
            if scheme != "pbkdf2" or algo != "sha256":
                return False
            iterations = int(iter_str)
            salt = bytes.fromhex(salt_hex)
            expected = bytes.fromhex(expected_hex)
        except (ValueError, TypeError):
            return False

        actual = hashlib.pbkdf2_hmac(
            "sha256",
            plain.encode("utf-8"),
            salt,
            iterations,
        )
        return hmac.compare_digest(actual, expected)


class JwtTokenService:
    """PyJWT token issuing and validation adapter."""

    def __init__(
        self, secret: str, algorithm: str = "HS256", ttl_minutes: int = 720
    ) -> None:
        self._secret = secret
        self._algorithm = algorithm
        self._ttl_minutes = ttl_minutes

    def create_token(self, subject: str, role: str) -> str:
        now = datetime.now(timezone.utc)
        payload = {
            "sub": subject,
            "role": role,
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=self._ttl_minutes)).timestamp()),
        }
        return jwt.encode(payload, self._secret, algorithm=self._algorithm)

    def decode_token(self, token: str) -> dict[str, Any]:
        try:
            decoded = jwt.decode(
                token,
                self._secret,
                algorithms=[self._algorithm],
                options={"require": ["sub", "exp"]},
            )
            return dict(decoded)
        except jwt.InvalidTokenError as exc:
            raise UnauthorizedError("Invalid or expired authentication token.") from exc


class SaltedSha256TelemetryHasher:
    """Salted SHA-256 visitor identifier anonymizer."""

    def __init__(self, salt: str) -> None:
        self._salt = salt

    def hash_visitor(self, raw_identifier: str) -> str:
        payload = f"{self._salt}:{raw_identifier}".encode("utf-8")
        return hashlib.sha256(payload).hexdigest()
